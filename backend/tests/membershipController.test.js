const test = require('node:test');
const assert = require('node:assert/strict');
const controller = require('../modules/cooperatives/controller/membershipController');
const service = require('../modules/cooperatives/service/membershipService');

function response() {
  return {
    statusCode: 200,
    body: null,
    status(code) { this.statusCode = code; return this; },
    json(body) { this.body = body; return this; }
  };
}

const code = 'AB'.repeat(16);
const groupId = '507f1f77bcf86cd799439011';

test('join code creates a pending admin approval request', async () => {
  const originalRequest = service.requestToJoin;
  service.requestToJoin = async (userId, receivedCode) => {
    assert.equal(userId, 'member-id');
    assert.equal(receivedCode, code);
    return { request: { status: 'pending' } };
  };
  try {
    const res = response();
    await controller.requestJoin({ params: { code }, user: { userId: 'member-id' } }, res);
    assert.equal(res.statusCode, 201);
    assert.equal(res.body.status, 'pending');
  } finally {
    service.requestToJoin = originalRequest;
  }
});

test('admin direct-add validates email and returns group capacity errors', async () => {
  const invalidRes = response();
  await controller.addMember({ params: { id: groupId }, body: { email: 'not-email' }, user: { userId: 'admin-id' } }, invalidRes);
  assert.equal(invalidRes.statusCode, 400);

  const originalAdd = service.addMemberByEmail;
  service.addMemberByEmail = async () => ({ full: true });
  try {
    const fullRes = response();
    await controller.addMember({ params: { id: groupId }, body: { email: 'member@example.com' }, user: { userId: 'admin-id' } }, fullRes);
    assert.equal(fullRes.statusCode, 409);
    assert.match(fullRes.body.message, /planned member count/);
  } finally {
    service.addMemberByEmail = originalAdd;
  }
});

test('admins can list requests and decide them through separate protected operations', async () => {
  const originalList = service.listJoinRequests;
  const originalReview = service.reviewJoinRequest;
  service.listJoinRequests = async () => ({ requests: [{ _id: 'request-id', status: 'pending' }] });
  service.reviewJoinRequest = async () => ({ request: { status: 'approved' } });
  try {
    const listRes = response();
    await controller.listRequests({ params: { id: groupId }, user: { userId: 'admin-id' } }, listRes);
    assert.equal(listRes.body[0].status, 'pending');

    const reviewRes = response();
    await controller.reviewRequest({ params: { id: groupId, requestId: groupId }, body: { decision: 'approve' }, user: { userId: 'admin-id' } }, reviewRes);
    assert.equal(reviewRes.body.request.status, 'approved');
  } finally {
    service.listJoinRequests = originalList;
    service.reviewJoinRequest = originalReview;
  }
});
