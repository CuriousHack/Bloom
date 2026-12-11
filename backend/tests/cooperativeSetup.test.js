const test = require('node:test');
const assert = require('node:assert/strict');
const controller = require('../modules/cooperatives/controller/cooperativeController');
const service = require('../modules/cooperatives/service/cooperativeService');
const Cooperative = require('../modules/cooperatives/model/Cooperative');

function response() {
  return {
    statusCode: 200,
    body: null,
    status(code) { this.statusCode = code; return this; },
    json(body) { this.body = body; return this; },
    send(body) { this.body = body; return this; }
  };
}

const validAjo = {
  contributionAmount: 5000,
  participantCount: 8,
  personalRound: 3,
  schedule: { frequency: 'weekly', every: 2, weekday: 3 }
};

test('group setup accepts flexible schedules such as every other Wednesday', () => {
  assert.equal(controller.validateGroup({ name: 'Ajo', mode: 'personal', planType: 'ajo', ajo: validAjo }), null);
  assert.equal(controller.validateGroup({ name: 'Ajo', mode: 'managed', planType: 'ajo', ajo: { ...validAjo, adminParticipates: true } }), null);
  assert.match(controller.validateGroup({ name: 'Ajo', mode: 'managed', planType: 'ajo', ajo: { ...validAjo, adminParticipates: 'yes' } }), /whether the admin participates/);
});

test('group setup rejects invalid participant, rotation, and twice-monthly dates', () => {
  assert.match(controller.validateGroup({ name: 'Ajo', planType: 'ajo', ajo: { ...validAjo, participantCount: 1 } }), /at least two participants/);
  assert.match(controller.validateGroup({ name: 'Ajo', planType: 'ajo', ajo: { ...validAjo, personalRound: 9 } }), /within the participant count/);
  assert.match(controller.validateGroup({
    name: 'Ajo', planType: 'ajo', ajo: { ...validAjo, schedule: { frequency: 'twiceMonthly', daysOfMonth: [15, 15] } }
  }), /two different contribution dates/);
});

test('legacy group creation remains a personal flexible plan by default', async () => {
  const originalCreate = service.create;
  let captured;
  service.create = async (userId, data) => { captured = { userId, data }; return { _id: 'group-id', ...data }; };
  try {
    const res = response();
    await controller.create({ body: { name: ' My Society ' }, user: { userId: 'user-id' } }, res);
    assert.equal(res.statusCode, 200);
    assert.equal(captured.userId, 'user-id');
    assert.equal(captured.data.name, 'My Society');
    assert.equal(captured.data.mode, 'personal');
    assert.equal(captured.data.planType, 'flexible');
    assert.ok(captured.data.startDate instanceof Date);
  } finally {
    service.create = originalCreate;
  }
});

test('managed group setup passes its mode and Ajo plan to the service', async () => {
  const originalCreate = service.create;
  let captured;
  service.create = async (_userId, data) => { captured = data; return data; };
  try {
    const res = response();
    await controller.create({
      body: { name: 'Friends Ajo', mode: 'managed', planType: 'ajo', startDate: '2026-12-01', ajo: validAjo },
      user: { userId: 'admin-id' }
    }, res);
    assert.equal(captured.mode, 'managed');
    assert.equal(captured.planType, 'ajo');
    assert.equal(captured.ajo.participantCount, 8);
    assert.equal(captured.ajo.adminParticipates, false);
    assert.equal(captured.startDate.toISOString(), '2026-12-01T00:00:00.000Z');
  } finally {
    service.create = originalCreate;
  }
});

test('managed Ajo capacity counts the admin only when they opt into the rotation', () => {
  const membershipService = require('../modules/cooperatives/service/membershipService');
  const base = {
    mode: 'managed',
    planType: 'ajo',
    creator: { toString: () => 'admin-id' },
    ajo: { participantCount: 2 },
    members: [{ toString: () => 'admin-id' }, { toString: () => 'member-id' }]
  };
  assert.equal(membershipService.isAtCapacity({ ...base, ajo: { ...base.ajo, adminParticipates: false } }), false);
  assert.equal(membershipService.isAtCapacity({ ...base, ajo: { ...base.ajo, adminParticipates: true } }), true);
  assert.equal(membershipService.isAtCapacity({ ...base, ajo: { ...base.ajo, adminParticipates: false }, members: [...base.members, { toString: () => 'second-member' }] }), true);
});

test('only the creator can activate a managed group', async () => {
  const originalFindById = Cooperative.findById;
  let saved = false;
  Cooperative.findById = async () => ({
    creator: { toString: () => 'admin-id' },
    mode: 'managed',
    status: 'pending',
    save: async function() { this.status = 'active'; saved = true; }
  });
  try {
    const denied = await service.activate('group-id', 'member-id');
    assert.deepEqual(denied, { forbidden: true });
    assert.equal(saved, false);
    const activated = await service.activate('group-id', 'admin-id');
    assert.equal(activated.group.status, 'active');
    assert.equal(saved, true);
  } finally {
    Cooperative.findById = originalFindById;
  }
});

test('activation endpoint rejects malformed IDs and returns missing groups clearly', async () => {
  const originalActivate = service.activate;
  const badIdRes = response();
  await controller.activate({ params: { id: 'bad-id' }, user: { userId: 'admin-id' } }, badIdRes);
  assert.equal(badIdRes.statusCode, 400);
  service.activate = async () => ({ missing: true });
  try {
    const missingRes = response();
    await controller.activate({ params: { id: '507f1f77bcf86cd799439011' }, user: { userId: 'admin-id' } }, missingRes);
    assert.equal(missingRes.statusCode, 404);
  } finally {
    service.activate = originalActivate;
  }
});
