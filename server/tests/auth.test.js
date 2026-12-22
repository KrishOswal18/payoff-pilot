import { describe, it, before, after, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import request from 'supertest';
import { app, startDb, stopDb, clearDb } from './helpers.js';
import { createApp } from '../src/app.js';
import { User } from '../src/models/User.js';

const newUser = { name: 'Krish', email: 'Krish@Example.com', password: 'password123' };

describe('Auth API', () => {
  before(startDb);
  after(stopDb);
  beforeEach(clearDb);

  it('registers a user and stores only a hashed password', async () => {
    const res = await request(app).post('/api/auth/register').send(newUser);

    assert.equal(res.status, 201);
    assert.ok(res.body.token);
    assert.equal(res.body.user.email, 'krish@example.com');
    assert.equal(res.body.user.password, undefined);
    assert.ok(res.body.user.id);

    const saved = await User.findOne({ email: 'krish@example.com' }).select('+password');
    assert.notEqual(saved.password, 'password123');
    assert.match(saved.password, /^\$2[aby]\$/);
  });

  it('rejects bad input with a message for each field', async () => {
    const res = await request(app)
      .post('/api/auth/register')
      .send({ name: 'K', email: 'not-an-email', password: 'short' });

    assert.equal(res.status, 400);
    assert.equal(res.body.error, 'Please check the highlighted fields');
    const fields = res.body.details.map((d) => d.field).sort();
    assert.deepEqual(fields, ['email', 'name', 'password']);
  });

  it('answers a duplicate email with 409', async () => {
    await request(app).post('/api/auth/register').send(newUser);
    const res = await request(app)
      .post('/api/auth/register')
      .send({ ...newUser, email: 'KRISH@example.com' });
    assert.equal(res.status, 409);
    assert.match(res.body.error, /already registered/);
  });

  it('logs in with the right password only', async () => {
    await request(app).post('/api/auth/register').send(newUser);

    const ok = await request(app)
      .post('/api/auth/login')
      .send({ email: 'krish@example.com', password: 'password123' });
    assert.equal(ok.status, 200);
    assert.ok(ok.body.token);

    const wrong = await request(app)
      .post('/api/auth/login')
      .send({ email: 'krish@example.com', password: 'wrong-password' });
    assert.equal(wrong.status, 401);
    assert.equal(wrong.body.error, 'Wrong email or password');

    const unknown = await request(app)
      .post('/api/auth/login')
      .send({ email: 'nobody@example.com', password: 'password123' });
    assert.equal(unknown.status, 401);
    assert.equal(unknown.body.error, 'Wrong email or password');
  });

  it('protects /me: no token or a fake token gets 401', async () => {
    const { body } = await request(app).post('/api/auth/register').send(newUser);

    assert.equal((await request(app).get('/api/auth/me')).status, 401);
    const fake = await request(app).get('/api/auth/me').set('Authorization', 'Bearer fake.token.here');
    assert.equal(fake.status, 401);

    const me = await request(app).get('/api/auth/me').set('Authorization', `Bearer ${body.token}`);
    assert.equal(me.status, 200);
    assert.equal(me.body.user.name, 'Krish');
  });

  it('limits login attempts per IP with a JSON 429', async () => {
    const strict = createApp({ authRateLimit: 3 });
    const attempt = () =>
      request(strict).post('/api/auth/login').send({ email: 'a@example.com', password: 'x' });

    for (let i = 0; i < 3; i += 1) assert.equal((await attempt()).status, 401);
    const blocked = await attempt();
    assert.equal(blocked.status, 429);
    assert.match(blocked.body.error, /Too many attempts/);
  });

  it('answers broken JSON, unknown routes and health checks clearly', async () => {
    const broken = await request(app)
      .post('/api/auth/login')
      .set('Content-Type', 'application/json')
      .send('{"email": ');
    assert.equal(broken.status, 400);
    assert.equal(broken.body.error, 'Request body is not valid JSON');

    const missing = await request(app).get('/api/does-not-exist');
    assert.equal(missing.status, 404);
    assert.match(missing.body.error, /Route not found/);

    const health = await request(app).get('/api/health');
    assert.deepEqual(health.body, { status: 'ok' });
    assert.ok(health.headers['x-content-type-options']); // helmet is on
  });
});
