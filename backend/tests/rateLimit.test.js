const test = require('node:test');
const assert = require('node:assert/strict');
const createRateLimit = require('../middleware/rateLimit');

function mockResponse() {
  return {
    statusCode: 200,
    headers: {},
    body: null,
    set(name, value) { this.headers[name] = value; return this; },
    status(code) { this.statusCode = code; return this; },
    json(body) { this.body = body; return this; }
  };
}

test('rate limiter allows requests up to the configured limit and then returns 429', () => {
  const limit = createRateLimit({ windowMs: 60_000, max: 2, message: 'Try later' });
  const req = { ip: '192.0.2.10' };

  for (let attempt = 0; attempt < 2; attempt += 1) {
    const res = mockResponse();
    let continued = false;
    limit(req, res, () => { continued = true; });
    assert.equal(continued, true);
    assert.equal(res.headers['RateLimit-Remaining'], String(1 - attempt));
  }

  const blocked = mockResponse();
  let continued = false;
  limit(req, blocked, () => { continued = true; });
  assert.equal(continued, false);
  assert.equal(blocked.statusCode, 429);
  assert.equal(blocked.body.message, 'Try later');
  assert.ok(Number(blocked.headers['Retry-After']) > 0);
});
