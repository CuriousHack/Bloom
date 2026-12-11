const test = require('node:test');
const assert = require('node:assert/strict');
const User = require('../modules/auth/model/User');
const authService = require('../modules/auth/service/authService');
const authController = require('../modules/auth/controller/authController');

function mockResponse() {
  return {
    statusCode: 200,
    body: null,
    status(code) { this.statusCode = code; return this; },
    json(body) { this.body = body; return this; },
    send(body) { this.body = body; return this; }
  };
}

test('change password rejects an incorrect current password', async () => {
  const originalFindById = User.findById;
  User.findById = async () => ({ comparePassword: async () => false });
  try {
    assert.deepEqual(await authService.changePassword('user-id', 'wrong', 'new-password'), { invalidCurrentPassword: true });
  } finally {
    User.findById = originalFindById;
  }
});

test('change password saves the new password after verifying the current password', async () => {
  const originalFindById = User.findById;
  const user = {
    password: 'hashed-current-password',
    comparePassword: async (candidate) => candidate === 'current-password',
    save: async function() { this.saved = true; }
  };
  User.findById = async () => user;
  try {
    const result = await authService.changePassword('user-id', 'current-password', 'new-password');
    assert.deepEqual(result, { updated: true });
    assert.equal(user.password, 'new-password');
    assert.equal(user.saved, true);
  } finally {
    User.findById = originalFindById;
  }
});

test('change password rejects a new password that does not meet the password policy', async () => {
  const res = mockResponse();
  await authController.changePassword({
    body: { currentPassword: 'current-password', newPassword: 'short' },
    user: { userId: 'user-id' }
  }, res);
  assert.equal(res.statusCode, 400);
  assert.match(res.body.message, /uppercase letter, a number, and a special character/);
});

test('registration rejects passwords that do not meet the password policy', async () => {
  const res = mockResponse();
  await authController.register({
    body: { fullName: 'Bloom User', email: 'user@example.com', password: 'weakpass' }
  }, res);
  assert.equal(res.statusCode, 400);
  assert.match(res.body.message, /uppercase letter, a number, and a special character/);
});

test('login does not enforce the new password policy', async () => {
  const originalLogin = authService.login;
  authService.login = async () => ({
    token: 'test-token',
    user: { _id: 'user-id', fullName: 'Bloom User' }
  });
  try {
    const res = mockResponse();
    await authController.login({ body: { email: 'user@example.com', password: 'legacy' } }, res);
    assert.equal(res.statusCode, 200);
    assert.equal(res.body.token, 'test-token');
  } finally {
    authService.login = originalLogin;
  }
});
