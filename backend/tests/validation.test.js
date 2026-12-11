const test = require('node:test');
const assert = require('node:assert/strict');
const {
  isObject,
  isNonEmptyString,
  isStrongPassword,
  isEmail,
  isObjectId,
  isPositiveAmount,
  isValidDate
} = require('../utils/validation');

test('request value validators accept expected values', () => {
  assert.equal(isObject({ key: 'value' }), true);
  assert.equal(isNonEmptyString(' Bloom '), true);
  assert.equal(isStrongPassword('BloomPass1!'), true);
  assert.equal(isEmail('person@example.com'), true);
  assert.equal(isObjectId('507f1f77bcf86cd799439011'), true);
  assert.equal(isPositiveAmount('12.50'), true);
  assert.equal(isValidDate('2026-12-11'), true);
});

test('request value validators reject malformed values', () => {
  assert.equal(isObject(null), false);
  assert.equal(isObject([]), false);
  assert.equal(isNonEmptyString('  '), false);
  assert.equal(isStrongPassword('alllower1!'), false);
  assert.equal(isStrongPassword('NoNumber!'), false);
  assert.equal(isStrongPassword('NoSpecial1'), false);
  assert.equal(isStrongPassword('Short1!'), false);
  assert.equal(isEmail('not-an-email'), false);
  assert.equal(isObjectId('not-an-id'), false);
  assert.equal(isPositiveAmount(''), false);
  assert.equal(isPositiveAmount(Infinity), false);
  assert.equal(isPositiveAmount(0), false);
  assert.equal(isValidDate('not-a-date'), false);
  assert.equal(isValidDate(''), false);
});
