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

test('group type changes validate mode, plan and required Ajo settings', () => {
  assert.equal(controller.validateGroupType({ mode: 'personal', planType: 'flexible' }), null);
  assert.match(controller.validateGroupType({ mode: 'other', planType: 'flexible' }), /personal or managed/);
  assert.match(controller.validateGroupType({ mode: 'managed', planType: 'ajo', ajo: {} }), /positive contribution amount/);
});

test('legacy groups can persist an explicit personal flexible category despite schema defaults', async () => {
  const AjoPayout = require('../modules/cooperatives/model/AjoPayout');
  const Contribution = require('../modules/contributions/model/Contribution');
  const originals = {
    findById: Cooperative.findById,
    payoutExists: AjoPayout.exists,
    contributionFind: Contribution.find
  };
  const group = Cooperative.hydrate({
    _id: '507f1f77bcf86cd799439011',
    name: 'Saved With Bess',
    creator: '507f1f77bcf86cd799439012',
    members: ['507f1f77bcf86cd799439012'],
    status: 'active'
  });
  group.save = async function() { this.saved = true; };
  Cooperative.findById = async () => group;
  AjoPayout.exists = async () => null;
  Contribution.find = () => ({ select: async () => [] });
  try {
    const result = await service.updateType('507f1f77bcf86cd799439011', '507f1f77bcf86cd799439012', { mode: 'personal', planType: 'flexible' });
    assert.equal(result.group, group);
    assert.equal(group.saved, true);
    assert.equal(group.isModified('mode'), true);
    assert.equal(group.isModified('planType'), true);
  } finally {
    Cooperative.findById = originals.findById;
    AjoPayout.exists = originals.payoutExists;
    Contribution.find = originals.contributionFind;
  }
});

test('changing a personal group to managed preserves history and prepares it for activation', async () => {
  const originals = {
    findById: Cooperative.findById,
    payoutExists: require('../modules/cooperatives/model/AjoPayout').exists,
    contributionFind: require('../modules/contributions/model/Contribution').find,
    contributionExists: require('../modules/contributions/model/Contribution').exists
  };
  const creator = { toString: () => 'owner-id' };
  const group = {
    creator,
    members: [creator],
    mode: 'personal',
    planType: 'flexible',
    status: 'active',
    save: async function() { this.saved = true; }
  };
  Cooperative.findById = async () => group;
  require('../modules/cooperatives/model/AjoPayout').exists = async () => null;
  require('../modules/contributions/model/Contribution').find = () => ({ select: async () => [] });
  require('../modules/contributions/model/Contribution').exists = async () => null;
  try {
    const result = await service.updateType('group-id', 'owner-id', { mode: 'managed', planType: 'flexible' });
    assert.equal(result.group, group);
    assert.equal(group.mode, 'managed');
    assert.equal(group.status, 'pending');
    assert.equal(group.joinCode.length, 32);
    assert.equal(group.planType, 'flexible');
    assert.equal(group.saved, true);
  } finally {
    Cooperative.findById = originals.findById;
    require('../modules/cooperatives/model/AjoPayout').exists = originals.payoutExists;
    require('../modules/contributions/model/Contribution').find = originals.contributionFind;
    require('../modules/contributions/model/Contribution').exists = originals.contributionExists;
  }
});

test('managed groups with additional members cannot be switched to personal', async () => {
  const originals = {
    findById: Cooperative.findById,
    payoutExists: require('../modules/cooperatives/model/AjoPayout').exists,
    contributionFind: require('../modules/contributions/model/Contribution').find,
    contributionExists: require('../modules/contributions/model/Contribution').exists
  };
  const group = {
    creator: { toString: () => 'owner-id' },
    members: [{ toString: () => 'owner-id' }, { toString: () => 'member-id' }],
    mode: 'managed', planType: 'flexible'
  };
  Cooperative.findById = async () => group;
  require('../modules/cooperatives/model/AjoPayout').exists = async () => null;
  require('../modules/contributions/model/Contribution').find = () => ({ select: async () => [] });
  require('../modules/contributions/model/Contribution').exists = async () => null;
  try {
    assert.deepEqual(await service.updateType('group-id', 'owner-id', { mode: 'personal', planType: 'flexible' }), { hasOtherMembers: true });
  } finally {
    Cooperative.findById = originals.findById;
    require('../modules/cooperatives/model/AjoPayout').exists = originals.payoutExists;
    require('../modules/contributions/model/Contribution').find = originals.contributionFind;
    require('../modules/contributions/model/Contribution').exists = originals.contributionExists;
  }
});

test('Ajo contribution amount cannot change after round contributions exist', async () => {
  const AjoPayout = require('../modules/cooperatives/model/AjoPayout');
  const Contribution = require('../modules/contributions/model/Contribution');
  const originals = { findById: Cooperative.findById, payoutExists: AjoPayout.exists, contributionFind: Contribution.find };
  const group = {
    creator: { toString: () => 'owner-id' },
    members: [{ toString: () => 'owner-id' }],
    mode: 'managed', planType: 'ajo',
    ajo: { contributionAmount: 5000, participantCount: 3, adminParticipates: true, schedule: { frequency: 'weekly', every: 1, weekday: 3 } }
  };
  Cooperative.findById = async () => group;
  AjoPayout.exists = async () => null;
  Contribution.find = () => ({ select: async () => [{ roundNumber: 1, amount: 5000 }] });
  try {
    const result = await service.updateType('group-id', 'owner-id', {
      mode: 'managed', planType: 'ajo',
      ajo: { contributionAmount: 7000, participantCount: 3, adminParticipates: true, schedule: { frequency: 'weekly', every: 1, weekday: 3 } }
    });
    assert.deepEqual(result, { ajoAmountLocked: true });
    assert.equal(group.ajo.contributionAmount, 5000);
  } finally {
    Cooperative.findById = originals.findById;
    AjoPayout.exists = originals.payoutExists;
    Contribution.find = originals.contributionFind;
  }
});
