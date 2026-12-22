import { describe, it, before, after, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import request from 'supertest';
import mongoose from 'mongoose';
import { app, startDb, stopDb, clearDb, signUp } from './helpers.js';
import { Debt } from '../src/models/Debt.js';

const card = { name: 'HDFC credit card', type: 'credit_card', balance: 85000, apr: 42, minPayment: 4250 };

describe('Debts API', () => {
  let auth;
  before(startDb);
  after(stopDb);
  beforeEach(async () => {
    await clearDb();
    auth = await signUp();
  });

  it('needs a login', async () => {
    const res = await request(app).get('/api/debts');
    assert.equal(res.status, 401);
    assert.equal(res.body.error, 'Please log in first');
  });

  it('creates, lists, reads, updates and deletes a debt', async () => {
    const created = await request(app).post('/api/debts').set('Authorization', auth).send(card);
    assert.equal(created.status, 201);
    const { id } = created.body.debt;
    assert.equal(created.body.debt.note, '');
    assert.equal(created.body.debt.user, undefined); // owner id is not sent back

    const list = await request(app).get('/api/debts').set('Authorization', auth);
    assert.equal(list.body.debts.length, 1);

    const one = await request(app).get(`/api/debts/${id}`).set('Authorization', auth);
    assert.equal(one.body.debt.apr, 42);

    const updated = await request(app)
      .put(`/api/debts/${id}`)
      .set('Authorization', auth)
      .send({ ...card, balance: 80000.5, note: '  Paid a bit  ' });
    assert.equal(updated.status, 200);
    assert.equal(updated.body.debt.balance, 80000.5);
    assert.equal(updated.body.debt.note, 'Paid a bit');

    const removed = await request(app).delete(`/api/debts/${id}`).set('Authorization', auth);
    assert.equal(removed.status, 204);
    assert.equal(await Debt.countDocuments(), 0);
  });

  it('returns field-level messages for invalid debts', async () => {
    const res = await request(app)
      .post('/api/debts')
      .set('Authorization', auth)
      .send({ name: 'X', type: 'loan_shark', balance: -1, apr: 120, minPayment: 0, note: 'x'.repeat(201) });

    assert.equal(res.status, 400);
    const byField = Object.fromEntries(res.body.details.map((d) => [d.field, d.message]));
    assert.deepEqual(Object.keys(byField).sort(), ['apr', 'balance', 'minPayment', 'name', 'note', 'type']);
    assert.equal(byField.apr, 'APR must be 100% or less');
    assert.equal(byField.type, 'Pick a debt type from the list');
  });

  it('rejects amounts with fractions of a paisa and text instead of numbers', async () => {
    const res = await request(app)
      .post('/api/debts')
      .set('Authorization', auth)
      .send({ ...card, balance: 100.123, minPayment: '4250' });
    assert.equal(res.status, 400);
    const fields = res.body.details.map((d) => d.field).sort();
    assert.deepEqual(fields, ['balance', 'minPayment']);
  });

  it('does not allow two debts with the same name (any case)', async () => {
    await request(app).post('/api/debts').set('Authorization', auth).send(card);
    const res = await request(app)
      .post('/api/debts')
      .set('Authorization', auth)
      .send({ ...card, name: 'hdfc CREDIT card' });
    assert.equal(res.status, 409);
  });

  it("hides other people's debts behind a 404", async () => {
    const created = await request(app).post('/api/debts').set('Authorization', auth).send(card);
    const { id } = created.body.debt;
    const stranger = await signUp();

    for (const call of [
      request(app).get(`/api/debts/${id}`),
      request(app).put(`/api/debts/${id}`).send(card),
      request(app).delete(`/api/debts/${id}`),
    ]) {
      const res = await call.set('Authorization', stranger);
      assert.equal(res.status, 404);
      assert.equal(res.body.error, 'Debt not found');
    }
    const theirList = await request(app).get('/api/debts').set('Authorization', stranger);
    assert.equal(theirList.body.debts.length, 0);
    assert.equal(await Debt.countDocuments(), 1); // still there
  });

  it('answers 404 for a missing id and 400 for a malformed one', async () => {
    const missing = new mongoose.Types.ObjectId().toString();
    assert.equal((await request(app).get(`/api/debts/${missing}`).set('Authorization', auth)).status, 404);
    const bad = await request(app).get('/api/debts/not-an-id').set('Authorization', auth);
    assert.equal(bad.status, 400);
    assert.equal(bad.body.details[0].message, 'Invalid id');
  });

  it('uses the database rules as a second line of defence', async () => {
    await assert.rejects(
      Debt.create({
        user: new mongoose.Types.ObjectId(),
        name: 'Bad',
        type: 'other',
        balance: 1,
        apr: 500,
        minPayment: 1,
      }),
      /apr/,
    );
  });
});
