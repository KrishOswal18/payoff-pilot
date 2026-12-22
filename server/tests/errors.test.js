import { describe, it, before, after, beforeEach, mock } from 'node:test';
import assert from 'node:assert/strict';
import request from 'supertest';
import jwt from 'jsonwebtoken';
import { app, startDb, stopDb, clearDb, signUp } from './helpers.js';
import { env } from '../src/config/env.js';
import { Debt } from '../src/models/Debt.js';
import { errorHandler } from '../src/middleware/errorHandler.js';

const card = { name: 'HDFC credit card', type: 'credit_card', balance: 85000, apr: 42, minPayment: 4250 };

// A stand-in for Express's res that records what the error handler sends
function fakeRes() {
  const res = { statusCode: null, body: null };
  res.status = (code) => {
    res.statusCode = code;
    return res;
  };
  res.json = (body) => {
    res.body = body;
    return res;
  };
  return res;
}

describe('Error responses', () => {
  let auth;
  before(startDb);
  after(stopDb);
  beforeEach(async () => {
    await clearDb();
    auth = await signUp();
  });

  it('answers 404, not 500, when a debt is deleted while it is being updated', async () => {
    const created = await request(app).post('/api/debts').set('Authorization', auth).send(card);
    const { id } = created.body.debt;

    // Another request deletes the debt between the lookup and the save
    const save = Debt.prototype.save;
    mock.method(Debt.prototype, 'save', async function (...args) {
      await Debt.deleteOne({ _id: this._id });
      return save.apply(this, args);
    });
    try {
      const res = await request(app).put(`/api/debts/${id}`).set('Authorization', auth).send(card);
      assert.equal(res.status, 404);
      assert.match(res.body.error, /deleted in the meantime/);
    } finally {
      mock.restoreAll();
    }
  });

  it('asks for JSON when the body is sent with another Content-Type', async () => {
    const res = await request(app)
      .post('/api/debts')
      .set('Authorization', auth)
      .set('Content-Type', 'text/plain')
      .send(JSON.stringify(card));
    assert.equal(res.status, 415);
    assert.match(res.body.error, /Content-Type: application\/json/);
    assert.equal(res.body.details, undefined); // no misleading per-field messages
  });

  it('still reports missing fields when no body is sent at all', async () => {
    const res = await request(app).post('/api/debts').set('Authorization', auth);
    assert.equal(res.status, 400);
    assert.ok(res.body.details.some((d) => d.field === 'name'));
  });

  it('explains a compressed body it cannot read', async () => {
    const res = await request(app)
      .post('/api/debts')
      .set('Authorization', auth)
      .set('Content-Type', 'application/json')
      .set('Content-Encoding', 'foo')
      .send(JSON.stringify(card));
    assert.equal(res.status, 415);
    assert.match(res.body.error, /unsupported Content-Encoding/);
  });

  it('explains a URL with a broken %-escape', async () => {
    const res = await request(app).get('/api/debts/%E0%A4%A').set('Authorization', auth);
    assert.equal(res.status, 400);
    assert.equal(res.body.error, 'The address contains invalid characters');
  });

  it('treats a signed token without a valid user id as an expired session', async () => {
    const token = jwt.sign({ userId: 'not-an-id' }, env.jwtSecret);
    const res = await request(app).get('/api/debts').set('Authorization', `Bearer ${token}`);
    assert.equal(res.status, 401);
    assert.match(res.body.error, /session has expired/);
  });

  it('sends the usual JSON 500 even for odd things thrown', () => {
    mock.method(console, 'error', () => {});
    try {
      for (const thrown of [null, 'boom', { status: 'teapot', message: 'secret detail' }]) {
        const res = fakeRes();
        errorHandler(thrown, {}, res, () => {});
        assert.equal(res.statusCode, 500);
        assert.deepEqual(res.body, { error: 'Something went wrong on our side. Please try again' });
      }
    } finally {
      mock.restoreAll();
    }
  });
});
