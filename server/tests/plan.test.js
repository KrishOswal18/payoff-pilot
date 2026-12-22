import { describe, it, before, after, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import request from 'supertest';
import { app, startDb, stopDb, clearDb, signUp, addDemoDebts } from './helpers.js';

describe('Plan API', () => {
  let auth;
  before(startDb);
  after(stopDb);
  beforeEach(async () => {
    await clearDb();
    auth = await signUp();
  });

  const post = (path, body) => request(app).post(path).set('Authorization', auth).send(body);

  it('says there is nothing to plan without debts (422)', async () => {
    const res = await post('/api/plan', { budget: 10000 });
    assert.equal(res.status, 422);
    assert.equal(res.body.code, 'NO_DEBTS');
  });

  it('builds all three strategies, the baseline and the best pick', async () => {
    await addDemoDebts(auth);
    const res = await post('/api/plan', { budget: 30000, startMonth: '2027-01' });

    assert.equal(res.status, 200);
    assert.equal(res.body.totalBalance, 815000);
    assert.equal(res.body.totalMinimums, 23650);
    assert.equal(res.body.extraPerMonth, 6350);
    const { avalanche, snowball, smart } = res.body.strategies;
    for (const s of [avalanche, snowball, smart]) {
      assert.ok(s.monthsToDebtFree > 0);
      assert.equal(s.schedule.length, s.monthsToDebtFree);
      assert.equal(s.series.length, s.monthsToDebtFree + 1);
      assert.equal(s.payoffOrder.length, 5);
    }
    assert.equal(smart.sameAs, 'avalanche');
    assert.equal(smart.search.totalOrders, 120);
    assert.equal(res.body.best, 'avalanche');
    assert.equal(res.body.baseline.paysOff, true);
    assert.equal(avalanche.debtFreeDate, '2029-08');
  });

  it('defaults the start month to next month', async () => {
    await addDemoDebts(auth);
    const res = await post('/api/plan', { budget: 30000 });
    const now = new Date();
    const next = new Date(now.getFullYear(), now.getMonth() + 1, 1);
    assert.equal(
      res.body.startMonth,
      `${next.getFullYear()}-${String(next.getMonth() + 1).padStart(2, '0')}`,
    );
  });

  it('explains a budget below the minimums with 422', async () => {
    await addDemoDebts(auth);
    const res = await post('/api/plan', { budget: 20000 });
    assert.equal(res.status, 422);
    assert.equal(res.body.code, 'BUDGET_BELOW_MINIMUMS');
    assert.match(res.body.error, /₹23,650/);
    assert.equal(res.body.details.totalMinimums, 23650);
  });

  it('validates the request body (400)', async () => {
    const res = await post('/api/plan', { budget: 'lots', startMonth: '2027-13' });
    assert.equal(res.status, 400);
    const fields = res.body.details.map((d) => d.field).sort();
    assert.deepEqual(fields, ['budget', 'startMonth']);
  });

  it('only uses the logged-in user’s debts', async () => {
    await addDemoDebts(auth);
    const other = await signUp();
    await request(app)
      .post('/api/debts')
      .set('Authorization', other)
      .send({ name: 'Car loan', type: 'vehicle_loan', balance: 300000, apr: 9, minPayment: 7000 });
    const res = await request(app).post('/api/plan').set('Authorization', other).send({ budget: 10000 });
    assert.equal(res.body.debtCount, 1);
    assert.equal(res.body.totalBalance, 300000);
  });

  it('answers what-if with months and rupees saved', async () => {
    await addDemoDebts(auth);
    const res = await post('/api/plan/what-if', { budget: 30000, extra: 5000, strategy: 'snowball' });
    assert.equal(res.status, 200);
    assert.equal(res.body.strategy, 'snowball');
    assert.ok(res.body.monthsSaved > 0);
    assert.ok(res.body.interestSaved > 0);
    assert.equal(res.body.boosted.budget, 35000);

    const bad = await post('/api/plan/what-if', { budget: 30000, extra: -5 });
    assert.equal(bad.status, 400);
  });

  it('finds the budget for a target month', async () => {
    await addDemoDebts(auth);
    const res = await post('/api/plan/target', { targetMonth: '2029-12', startMonth: '2027-01' });
    assert.equal(res.status, 200);
    assert.equal(res.body.possible, true);
    assert.equal(res.body.budget, 27200);

    const past = await post('/api/plan/target', { targetMonth: '2026-01', startMonth: '2027-01' });
    assert.equal(past.body.possible, false);
  });
});
