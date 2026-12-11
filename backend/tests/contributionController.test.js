const test = require('node:test');
const assert = require('node:assert/strict');
const controller = require('../modules/contributions/controller/contributionController');
const service = require('../modules/contributions/service/contributionService');
const Cooperative = require('../modules/cooperatives/model/Cooperative');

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

test('update rejects invalid payment IDs and fields', async () => {
  const res = response();
  await controller.update({ params: { id: 'bad-id' }, body: { amount: -2 }, user: { userId: 'user-id' } }, res);
  assert.equal(res.statusCode, 400);
});
