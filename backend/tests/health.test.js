const test = require('node:test');
const assert = require('node:assert/strict');
const mongoose = require('mongoose');
const { healthCheck } = require('../server');

test('health reports unavailable while MongoDB is disconnected', async () => {
  const originalReadyState = mongoose.connection.readyState;
  mongoose.connection.readyState = 0;
  try {
    const res = {
      statusCode: 200,
      body: null,
      status(code) { this.statusCode = code; return this; },
      json(body) { this.body = body; return this; }
    };
    healthCheck({}, res);
    assert.equal(res.statusCode, 503);
    assert.deepEqual(res.body, {
      status: 'Bloom API is unavailable',
      database: 'disconnected'
    });
  } finally {
    mongoose.connection.readyState = originalReadyState;
  }
});
