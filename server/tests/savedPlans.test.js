import { describe, it, before, after, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import request from 'supertest';
import { app, startDb, stopDb, clearDb, signUp, addDemoDebts } from './helpers.js';
import { SavedPlan } from '../src/models/SavedPlan.js';

describe('Saved plans API', () => {
  let auth;
  before(startDb);
  after(stopDb);
  beforeEach(async () => {
    await clearDb();
    auth = await signUp();
    await addDemoDebts(auth);
  });

  const save = (body, who = auth) => request(app).post('/api/plans').set('Authorization', who).send(body);

  it('saves a snapshot computed by the server, without the schedule', async () => {
    const res = await save({ name: 'Bonus month plan', budget: 30000, startMonth: '2027-01' });

    assert.equal(res.status, 201);
    const { plan } = res.body;
    assert.equal(plan.name, 'Bonus month plan');
    assert.equal(plan.best, 'avalanche');
    assert.equal(plan.debts.length, 5);
    assert.equal(plan.strategies.length, 3);
    const smart = plan.strategies.find((s) => s.strategy === 'smart');
    assert.equal(smart.sameAs, 'avalanche');
    assert.equal(smart.debtFreeDate, '2029-08');
    assert.equal(smart.schedule, undefined);
    assert.equal(smart.payoffOrder.length, 5);
  });

  it('lists newest first and deletes', async () => {
    await save({ name: 'First', budget: 25000 });
    await save({ name: 'Second', budget: 35000 });

    const list = await request(app).get('/api/plans').set('Authorization', auth);
    assert.deepEqual(
      list.body.plans.map((p) => p.name),
      ['Second', 'First'],
    );

    const id = list.body.plans[0].id;
    const removed = await request(app).delete(`/api/plans/${id}`).set('Authorization', auth);
    assert.equal(removed.status, 204);
    assert.equal(await SavedPlan.countDocuments(), 1);
  });

  it('validates the name and refuses an impossible budget', async () => {
    const noName = await save({ name: ' ', budget: 30000 });
    assert.equal(noName.status, 400);
    assert.equal(noName.body.details[0].field, 'name');

    const tooLow = await save({ name: 'Too low', budget: 1000 });
    assert.equal(tooLow.status, 422);
    assert.equal(await SavedPlan.countDocuments(), 0);
  });

  it("keeps other people's saved plans private", async () => {
    const res = await save({ name: 'Mine', budget: 30000 });
    const stranger = await signUp();

    const list = await request(app).get('/api/plans').set('Authorization', stranger);
    assert.equal(list.body.plans.length, 0);
    const del = await request(app).delete(`/api/plans/${res.body.plan.id}`).set('Authorization', stranger);
    assert.equal(del.status, 404);
    assert.equal(await SavedPlan.countDocuments(), 1);
  });
});
