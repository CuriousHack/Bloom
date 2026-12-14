const test = require('node:test');
const assert = require('node:assert/strict');
const controller = require('../modules/contributions/controller/contributionController');
const service = require('../modules/contributions/service/contributionService');
const Cooperative = require('../modules/cooperatives/model/Cooperative');
const Contribution = require('../modules/contributions/model/Contribution');

function response() {
  return {
    statusCode: 200,
    body: undefined,
    status(code) { this.statusCode = code; return this; },
    json(body) { this.body = body; return this; },
    send(body) { this.body = body; return this; }
  };
}

test('create rejects invalid amounts before calling the service', async () => {
  const originalCreate = service.create;
  let called = false;
  service.create = async () => { called = true; };
  try {
    const res = response();
    await controller.create({ body: { cooperativeId: '507f1f77bcf86cd799439011', amount: 0, date: '2026-12-11' }, user: { userId: 'user-id' } }, res);
    assert.equal(res.statusCode, 400);
    assert.equal(called, false);
  } finally {
    service.create = originalCreate;
  }
});

test('create returns forbidden when user is not a society member', async () => {
  const originalCreate = service.create;
  service.create = async () => ({ forbidden: true });
  try {
    const res = response();
    await controller.create({ body: { cooperativeId: '507f1f77bcf86cd799439011', amount: 10, date: '2026-12-11' }, user: { userId: 'user-id' } }, res);
    assert.equal(res.statusCode, 403);
    assert.match(res.body.message, /belong to this society/);
  } finally {
    service.create = originalCreate;
  }
});

test('create does not accept contributions for a pending managed group', async () => {
  const originalCreate = service.create;
  service.create = async () => ({ pending: true });
  try {
    const res = response();
    await controller.create({ body: { cooperativeId: '507f1f77bcf86cd799439011', amount: 10, date: '2026-12-11' }, user: { userId: 'user-id' } }, res);
    assert.equal(res.statusCode, 409);
    assert.match(res.body.message, /pending activation/);
  } finally {
    service.create = originalCreate;
  }
});

test('contribution service checks society membership before saving', async () => {
  const originalFindOne = Cooperative.findOne;
  let query;
  Cooperative.findOne = (criteria) => {
    query = criteria;
    return { select: async () => null };
  };
  try {
    const result = await service.create('user-id', {
      cooperativeId: '507f1f77bcf86cd799439011', amount: 25, date: '2026-12-11'
    });
    assert.deepEqual(query, { _id: '507f1f77bcf86cd799439011', members: 'user-id' });
    assert.deepEqual(result, { forbidden: true });
  } finally {
    Cooperative.findOne = originalFindOne;
  }
});

test('managed Ajo admin cannot submit as a contributor when they opted out', async () => {
  const originalFindOne = Cooperative.findOne;
  Cooperative.findOne = () => ({ select: async () => ({
    _id: 'group-id', status: 'active', mode: 'managed', planType: 'ajo',
    creator: { toString: () => 'admin-id' }, ajo: { adminParticipates: false }
  }) });
  try {
    const result = await service.create('admin-id', {
      cooperativeId: 'group-id', amount: 25, date: '2026-12-11'
    });
    assert.deepEqual(result, { notParticipant: true });
  } finally {
    Cooperative.findOne = originalFindOne;
  }
});

test('update rejects invalid payment IDs and fields', async () => {
  const res = response();
  await controller.update({ params: { id: 'bad-id' }, body: { amount: -2 }, user: { userId: 'user-id' } }, res);
  assert.equal(res.statusCode, 400);
});

test('update returns a locked response after the 12-hour edit window', async () => {
  const originalUpdate = service.update;
  service.update = async () => ({ locked: true, lockExpiresAt: new Date('2026-12-11T12:00:00Z') });
  try {
    const res = response();
    await controller.update({ params: { id: '507f1f77bcf86cd799439011' }, body: { amount: 20 }, user: { userId: 'user-id' } }, res);
    assert.equal(res.statusCode, 423);
    assert.equal(res.body.lockExpiresAt.toISOString(), '2026-12-11T12:00:00.000Z');
  } finally {
    service.update = originalUpdate;
  }
});

test('contribution service refuses edits after 12 hours without saving', async () => {
  const originalFindById = Contribution.findById;
  const originalCooperativeFindById = Cooperative.findById;
  let saved = false;
  Cooperative.findById = () => ({ select: async () => ({ mode: 'personal' }) });
  Contribution.findById = async () => ({
    _id: { getTimestamp: () => new Date(Date.now() - 13 * 60 * 60 * 1000) },
    user: { toString: () => 'user-id' },
    save: async () => { saved = true; }
  });
  try {
    const result = await service.update('payment-id', 'user-id', { amount: 20 });
    assert.equal(result.locked, true);
    assert.equal(saved, false);
  } finally {
    Contribution.findById = originalFindById;
    Cooperative.findById = originalCooperativeFindById;
  }
});

test('contribution service records changed values and update time', async () => {
  const originalFindById = Contribution.findById;
  const originalCooperativeFindById = Cooperative.findById;
  const payment = {
    _id: { getTimestamp: () => new Date() },
    user: { toString: () => 'user-id' },
    amount: 10,
    description: 'Old note',
    date: new Date('2026-12-10T00:00:00Z'),
    changeHistory: [],
    save: async function() { this.saved = true; },
    populate: async function() { return this; }
  };
  Contribution.findById = async () => payment;
  Cooperative.findById = () => ({ select: async () => ({ mode: 'personal' }) });
  try {
    const result = await service.update('payment-id', 'user-id', {
      amount: 20, description: 'New note', date: '2026-12-11'
    });
    assert.equal(result.contribution, payment);
    assert.equal(payment.saved, true);
    assert.ok(payment.lastUpdatedAt instanceof Date);
    assert.equal(payment.changeHistory.length, 1);
    assert.deepEqual(payment.changeHistory[0].changes.amount, { from: 10, to: 20 });
    assert.deepEqual(payment.changeHistory[0].changes.description, { from: 'Old note', to: 'New note' });
    assert.ok(payment.changeHistory[0].changes.date.from instanceof Date);
    assert.ok(payment.changeHistory[0].changes.date.to instanceof Date);
  } finally {
    Contribution.findById = originalFindById;
    Cooperative.findById = originalCooperativeFindById;
  }
});

test('managed contribution edits wait for admin approval and do not alter recorded values', async () => {
  const originalFindById = Contribution.findById;
  const originalCooperativeFindById = Cooperative.findById;
  const payment = {
    _id: { getTimestamp: () => new Date() },
    user: { toString: () => 'member-id' },
    cooperative: 'group-id',
    approvalStatus: 'approved',
    amount: 100,
    description: 'Original',
    date: new Date('2026-12-10T00:00:00Z'),
    save: async function() { this.saved = true; },
    populate: async function() { return this; }
  };
  Contribution.findById = async () => payment;
  Cooperative.findById = () => ({ select: async () => ({ mode: 'managed' }) });
  try {
    const result = await service.update('payment-id', 'member-id', { amount: 200 });
    assert.equal(payment.amount, 100);
    assert.equal(payment.pendingUpdate.changes.amount.to, 200);
    assert.equal(result.updatePending, true);
    assert.equal(payment.saved, true);
  } finally {
    Contribution.findById = originalFindById;
    Cooperative.findById = originalCooperativeFindById;
  }
});

test('managed contribution updates lock after one hour', async () => {
  const originalFindById = Contribution.findById;
  const originalCooperativeFindById = Cooperative.findById;
  Contribution.findById = async () => ({
    _id: { getTimestamp: () => new Date(Date.now() - 61 * 60 * 1000) },
    user: { toString: () => 'member-id' }
  });
  Cooperative.findById = () => ({ select: async () => ({ mode: 'managed' }) });
  try {
    const result = await service.update('payment-id', 'member-id', { amount: 200 });
    assert.equal(result.locked, true);
    assert.equal(result.editWindowHours, 1);
  } finally {
    Contribution.findById = originalFindById;
    Cooperative.findById = originalCooperativeFindById;
  }
});

test('admin approval applies a pending managed update and writes its audit entry', async () => {
  const originalContributionFindById = Contribution.findById;
  const originalCooperativeFindById = Cooperative.findById;
  const payment = {
    cooperative: 'group-id',
    approvalStatus: 'approved',
    amount: 100,
    pendingUpdate: { requestedAt: new Date(), changes: { amount: { from: 100, to: 250 } } },
    changeHistory: [],
    save: async function() { this.saved = true; },
    populate: async function() { return this; }
  };
  Contribution.findById = async () => payment;
  Cooperative.findById = async () => ({ creator: { toString: () => 'admin-id' }, mode: 'managed' });
  try {
    const result = await service.review('payment-id', 'admin-id', 'approve');
    assert.equal(result.contribution.amount, 250);
    assert.equal(result.contribution.pendingUpdate, undefined);
    assert.equal(result.contribution.changeHistory[0].status, 'approved');
    assert.ok(result.contribution.lastUpdatedAt instanceof Date);
  } finally {
    Contribution.findById = originalContributionFindById;
    Cooperative.findById = originalCooperativeFindById;
  }
});

test('a rejected managed contribution can be resubmitted for review within an hour of the admin decision', async () => {
  const originalFindById = Contribution.findById;
  const originalCooperativeFindById = Cooperative.findById;
  const payment = {
    _id: { getTimestamp: () => new Date(Date.now() - 4 * 60 * 60 * 1000) },
    user: { toString: () => 'member-id' },
    cooperative: 'group-id',
    approvalStatus: 'rejected',
    amount: 100,
    description: 'Paid outside Bloom',
    date: new Date(),
    submittedAt: new Date(Date.now() - 3 * 60 * 60 * 1000),
    reviewedAt: new Date(Date.now() - 20 * 60 * 1000),
    reviewedBy: 'admin-id',
    changeHistory: [],
    save: async function() { this.saved = true; },
    populate: async function() { return this; }
  };
  Contribution.findById = async () => payment;
  Cooperative.findById = () => ({ select: async () => ({ mode: 'managed' }) });
  try {
    const result = await service.update('payment-id', 'member-id', {
      amount: 100, description: 'Paid outside Bloom', date: payment.date.toISOString()
    });
    assert.equal(result.resubmitted, true);
    assert.equal(payment.approvalStatus, 'pending');
    assert.ok(payment.submittedAt instanceof Date);
    assert.equal(payment.reviewedAt, undefined);
    assert.equal(payment.reviewedBy, undefined);
    assert.equal(payment.changeHistory[0].status, 'pending');
    assert.equal(payment.changeHistory[0].reviewedAt, undefined);
  } finally {
    Contribution.findById = originalFindById;
    Cooperative.findById = originalCooperativeFindById;
  }
});

test('rejected managed contribution correction window expires one hour after the latest admin decision', async () => {
  const originalFindById = Contribution.findById;
  const originalCooperativeFindById = Cooperative.findById;
  Contribution.findById = async () => ({
    _id: { getTimestamp: () => new Date(Date.now() - 10 * 24 * 60 * 60 * 1000) },
    user: { toString: () => 'member-id' },
    approvalStatus: 'rejected',
    submittedAt: new Date(Date.now() - 5 * 60 * 60 * 1000),
    reviewedAt: new Date(Date.now() - 61 * 60 * 1000)
  });
  Cooperative.findById = () => ({ select: async () => ({ mode: 'managed' }) });
  try {
    const result = await service.update('payment-id', 'member-id', { description: 'Correction' });
    assert.equal(result.locked, true);
    assert.equal(result.editWindowHours, 1);
    assert.equal(result.editWindowAnchor, 'latest admin decision');
  } finally {
    Contribution.findById = originalFindById;
    Cooperative.findById = originalCooperativeFindById;
  }
});

test('admin approval resolves all pending resubmission audit entries', async () => {
  const originalContributionFindById = Contribution.findById;
  const originalCooperativeFindById = Cooperative.findById;
  const payment = {
    cooperative: 'group-id',
    approvalStatus: 'pending',
    submittedAt: new Date(),
    changeHistory: [
      { changedAt: new Date(), changes: {}, status: 'pending' },
      { changedAt: new Date(), changes: { description: { from: 'Old', to: 'Corrected' } }, status: 'pending' }
    ],
    save: async function() { this.saved = true; },
    populate: async function() { return this; }
  };
  Contribution.findById = async () => payment;
  Cooperative.findById = async () => ({ creator: { toString: () => 'admin-id' }, mode: 'managed' });
  try {
    await service.review('payment-id', 'admin-id', 'approve');
    assert.equal(payment.approvalStatus, 'approved');
    assert.ok(payment.changeHistory.every((entry) => entry.status === 'approved'));
    assert.ok(payment.changeHistory.every((entry) => entry.reviewedBy === 'admin-id'));
  } finally {
    Contribution.findById = originalContributionFindById;
    Cooperative.findById = originalCooperativeFindById;
  }
});

test('legacy flexible contributions without a round remain editable after their group is converted to Ajo', async () => {
  const originalContributionFindById = Contribution.findById;
  const originalCooperativeFindById = Cooperative.findById;
  const payment = {
    user: { toString: () => 'user-id' },
    cooperative: 'group-id',
    createdAt: new Date(),
    amount: 1000,
    date: new Date(),
    description: '',
    changeHistory: [],
    save: async function() { this.saved = true; },
    populate: async function() { return this; }
  };
  Contribution.findById = async () => payment;
  Cooperative.findById = () => ({ select: async () => ({ mode: 'personal', planType: 'ajo', ajo: { contributionAmount: 5000 } }) });
  try {
    const result = await service.update('payment-id', 'user-id', { amount: 2000 });
    assert.equal(result.fixedAmount, undefined);
    assert.equal(payment.amount, 2000);
    assert.equal(payment.saved, true);
  } finally {
    Contribution.findById = originalContributionFindById;
    Cooperative.findById = originalCooperativeFindById;
  }
});

test('orphan contribution can be assigned to an owned personal flexible group without changing its values', async () => {
  const originals = {
    contributionFindById: Contribution.findById,
    cooperativeExists: Cooperative.exists,
    cooperativeFindOne: Cooperative.findOne
  };
  const contribution = {
    _id: 'payment-id', user: { toString: () => 'user-id' }, cooperative: null,
    amount: 2500, date: new Date('2026-11-01'), description: 'Old contribution',
    save: async function() { this.saved = true; },
    populate: async function() { return this; }
  };
  const group = {
    _id: 'personal-group-id', creator: { toString: () => 'user-id' },
    mode: 'personal', planType: 'flexible', status: 'active', deletionPending: false
  };
  Contribution.findById = async () => contribution;
  Cooperative.exists = async () => ({ _id: 'personal-group-id' });
  Cooperative.findOne = () => ({ select: async () => group });
  try {
    const result = await service.assignToPersonalGroup('payment-id', 'user-id', 'personal-group-id');
    assert.equal(result.contribution, contribution);
    assert.equal(contribution.cooperative, group._id);
    assert.equal(contribution.roundNumber, undefined);
    assert.equal(contribution.amount, 2500);
    assert.equal(contribution.description, 'Old contribution');
    assert.equal(contribution.date.toISOString(), '2026-11-01T00:00:00.000Z');
  } finally {
    Contribution.findById = originals.contributionFindById;
    Cooperative.exists = originals.cooperativeExists;
    Cooperative.findOne = originals.cooperativeFindOne;
  }
});

test('orphan contributions cannot be assigned to managed groups', async () => {
  const originals = { contributionFindById: Contribution.findById, cooperativeExists: Cooperative.exists, cooperativeFindOne: Cooperative.findOne };
  Contribution.findById = async () => ({ user: { toString: () => 'user-id' }, cooperative: null });
  Cooperative.exists = async () => ({ _id: 'group-id' });
  Cooperative.findOne = () => ({ select: async () => ({ _id: 'group-id', creator: { toString: () => 'user-id' }, mode: 'managed' }) });
  try {
    assert.deepEqual(await service.assignToPersonalGroup('payment-id', 'user-id', 'group-id'), { managedGroup: true });
  } finally {
    Contribution.findById = originals.contributionFindById;
    Cooperative.exists = originals.cooperativeExists;
    Cooperative.findOne = originals.cooperativeFindOne;
  }
});

test('personal Ajo assignment requires an available round and matching fixed amount', async () => {
  const originals = {
    contributionFindById: Contribution.findById,
    contributionExists: Contribution.exists,
    cooperativeExists: Cooperative.exists,
    cooperativeFindOne: Cooperative.findOne
  };
  const contribution = { user: { toString: () => 'user-id' }, cooperative: null, amount: 2500 };
  const group = {
    _id: 'personal-ajo-id', creator: { toString: () => 'user-id' }, mode: 'personal', planType: 'ajo',
    status: 'active', deletionPending: false, ajo: { participantCount: 4, contributionAmount: 5000 }
  };
  Contribution.findById = async () => contribution;
  let roundExists = null;
  Contribution.exists = async () => roundExists;
  Cooperative.exists = async () => ({ _id: 'group-id' });
  Cooperative.findOne = () => ({ select: async () => group });
  try {
    assert.deepEqual(await service.assignToPersonalGroup('payment-id', 'user-id', 'personal-ajo-id', 2), { amountMismatch: true });
    contribution.amount = 5000;
    assert.deepEqual(await service.assignToPersonalGroup('payment-id', 'user-id', 'personal-ajo-id'), { roundRequired: true });
    roundExists = { _id: 'existing-round' };
    assert.deepEqual(await service.assignToPersonalGroup('payment-id', 'user-id', 'personal-ajo-id', 2), { roundAlreadyRecorded: true });
  } finally {
    Contribution.findById = originals.contributionFindById;
    Contribution.exists = originals.contributionExists;
    Cooperative.exists = originals.cooperativeExists;
    Cooperative.findOne = originals.cooperativeFindOne;
  }
});
