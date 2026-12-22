import './setup-env.js';
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { parseEnv } from '../src/config/env.js';

describe('Environment settings', () => {
  it('fills in safe defaults', () => {
    const env = parseEnv({ JWT_SECRET: 'a-secret-of-16-chars' });
    assert.equal(env.port, 5050);
    assert.equal(env.clientUrl, 'http://localhost:5173');
    assert.equal(env.nodeEnv, 'development');
  });

  it('lists every problem at once', () => {
    assert.throws(
      () => parseEnv({ JWT_SECRET: 'short', MONGO_URI: 'postgres://x', PORT: 'abc' }),
      (err) => /JWT_SECRET/.test(err.message) && /MONGO_URI/.test(err.message) && /PORT/.test(err.message),
    );
  });
});
