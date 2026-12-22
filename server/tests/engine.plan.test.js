import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { buildPlan, whatIf, findBudgetForTarget, PlanError } from '../src/engine/index.js';
import { DEMO_DEBTS } from '../src/demoDebts.js';

const START = '2027-01';
const DEMO = DEMO_DEBTS.map((d, i) => ({ ...d, id: `d${i}` }));

// assert.throws with a check on our error code
const throwsPlanError = (fn, code, messagePattern) =>
  assert.throws(fn, (err) => {
    assert.ok(err instanceof PlanError, `expected PlanError, got ${err}`);
    assert.equal(err.code, code);
    if (messagePattern) assert.match(err.message, messagePattern);
    return true;
  });

describe('engine: what-if', () => {
  it('reports months and rupees saved by paying more each month', () => {
    const result = whatIf(DEMO, { budget: 30000, extra: 5000, strategy: 'avalanche', startMonth: START });
    const plain = buildPlan(DEMO, { budget: 30000, startMonth: START }).strategies.avalanche;
    const boosted = buildPlan(DEMO, { budget: 35000, startMonth: START }).strategies.avalanche;

    assert.equal(result.current.monthsToDebtFree, plain.monthsToDebtFree);
    assert.equal(result.boosted.monthsToDebtFree, boosted.monthsToDebtFree);
    assert.equal(result.monthsSaved, plain.monthsToDebtFree - boosted.monthsToDebtFree);
    assert.equal(
      Math.round(result.interestSaved * 100),
      Math.round((plain.totalInterest - boosted.totalInterest) * 100),
    );
    assert.ok(result.monthsSaved > 0);
    assert.equal(result.current.schedule, undefined); // light response for the slider
  });

  for (const strategy of ['avalanche', 'snowball', 'smart']) {
    it(`never takes longer or costs more with more money (${strategy})`, () => {
      let previous = { months: Infinity, interest: Infinity };
      for (let extra = 0; extra <= 30000; extra += 1500) {
        const { boosted } = whatIf(DEMO, { budget: 23650, extra, strategy, startMonth: START });
        assert.ok(boosted.monthsToDebtFree <= previous.months, `months went up at extra ₹${extra}`);
        assert.ok(boosted.totalInterest <= previous.interest, `interest went up at extra ₹${extra}`);
        previous = { months: boosted.monthsToDebtFree, interest: boosted.totalInterest };
      }
    });
  }

  it('returns zero savings for zero extra', () => {
    const result = whatIf(DEMO, { budget: 30000, extra: 0, startMonth: START });
    assert.equal(result.monthsSaved, 0);
    assert.equal(result.interestSaved, 0);
  });

  it('rejects an unknown strategy or a negative extra', () => {
    throwsPlanError(
      () => whatIf(DEMO, { budget: 30000, extra: 100, strategy: 'yolo', startMonth: START }),
      'INVALID_STRATEGY',
    );
    throwsPlanError(() => whatIf(DEMO, { budget: 30000, extra: -1, startMonth: START }), 'INVALID_EXTRA');
  });
});

describe('engine: target date budget finder', () => {
  const monthsAt = (budget, strategy = 'smart') =>
    buildPlan(DEMO, { budget, startMonth: START, includeSchedule: false }).strategies[strategy]
      .monthsToDebtFree;

  for (const targetMonth of ['2028-12', '2029-06', '2030-01']) {
    it(`finds the smallest budget in steps of ₹100 to be debt-free by ${targetMonth}`, () => {
      const result = findBudgetForTarget(DEMO, { targetMonth, startMonth: START });

      assert.equal(result.possible, true);
      assert.equal(result.budget % 100, 0);
      assert.ok(monthsAt(result.budget) <= result.targetMonths, 'the budget found must meet the date');
      assert.ok(monthsAt(result.budget - 100) > result.targetMonths, '₹100 less must miss the date');
      assert.ok(result.debtFreeDate <= targetMonth);
    });
  }

  it('works with a fixed strategy too', () => {
    const result = findBudgetForTarget(DEMO, {
      targetMonth: '2029-06',
      startMonth: START,
      strategy: 'snowball',
    });
    assert.ok(monthsAt(result.budget, 'snowball') <= result.targetMonths);
    assert.ok(monthsAt(result.budget - 100, 'snowball') > result.targetMonths);
  });

  it('says when the minimums alone already meet the date', () => {
    const result = findBudgetForTarget(DEMO, { targetMonth: '2034-12', startMonth: START });
    assert.equal(result.limitedByMinimums, true);
    assert.equal(result.budget, 23700); // ₹23,650 of minimums, rounded up to ₹100
  });

  it('can clear everything in the first month if the target is the start month', () => {
    const result = findBudgetForTarget(DEMO, { targetMonth: START, startMonth: START });
    assert.equal(result.monthsToDebtFree, 1);
    assert.ok(result.budget >= 815000); // the total balance
  });

  it('reports a target before the start month as impossible', () => {
    const result = findBudgetForTarget(DEMO, { targetMonth: '2026-06', startMonth: START });
    assert.equal(result.possible, false);
    assert.match(result.reason, /before your first payment month/);
  });

  it('rejects a target more than 50 years away', () => {
    throwsPlanError(
      () => findBudgetForTarget(DEMO, { targetMonth: '2090-01', startMonth: START }),
      'TARGET_TOO_FAR',
    );
  });
});

describe('engine: guards', () => {
  it('needs at least one debt with money owed', () => {
    throwsPlanError(() => buildPlan([], { budget: 5000, startMonth: START }), 'NO_DEBTS');
    throwsPlanError(
      () =>
        buildPlan([{ id: 'x', name: 'Done', balance: 0, apr: 10, minPayment: 100 }], {
          budget: 5000,
          startMonth: START,
        }),
      'NO_DEBTS',
      /zero balance/,
    );
  });

  it('rejects a budget below the sum of minimums and says how much is needed', () => {
    throwsPlanError(
      () => buildPlan(DEMO, { budget: 20000, startMonth: START }),
      'BUDGET_BELOW_MINIMUMS',
      /₹20,000 .* add up to ₹23,650/,
    );
  });

  it('accepts a budget exactly equal to the minimums', () => {
    const plan = buildPlan(DEMO, { budget: 23650, startMonth: START, includeSchedule: false });
    assert.equal(plan.extraPerMonth, 0);
    assert.ok(plan.strategies.smart.monthsToDebtFree > 0);
  });

  it('names a debt whose minimum never covers its interest and never gets extra', () => {
    // ₹2,00,000 at 36%: ₹6,000 interest a month against a ₹2,000 minimum, and no extra money
    const debts = [{ id: 'c', name: 'Old store card', balance: 200000, apr: 36, minPayment: 2000 }];
    throwsPlanError(
      () => buildPlan(debts, { budget: 2000, startMonth: START }),
      'DEBT_NEVER_SHRINKS',
      /Old store card/,
    );
  });

  it('stops at 600 months and explains why', () => {
    // ₹10,00,000 at 12% costs ₹10,000 a month; paying ₹10,010 clears only ₹10 a month at first (about 694 months)
    const debts = [{ id: 'h', name: 'Home loan', balance: 1000000, apr: 12, minPayment: 10010 }];
    throwsPlanError(
      () => buildPlan(debts, { budget: 10010, startMonth: START }),
      'TOO_LONG',
      /won't be paid off within 50 years/,
    );
  });

  it('names the growing debt when extra money is too small to ever catch up', () => {
    const debts = [{ id: 'c', name: 'Store card', balance: 200000, apr: 36, minPayment: 2000 }];
    throwsPlanError(() => buildPlan(debts, { budget: 3000, startMonth: START }), 'TOO_LONG', /Store card/);
  });

  it('rejects nonsense numbers and months', () => {
    const bad = (debt) => () =>
      buildPlan([{ id: 'x', name: 'X', ...debt }], { budget: 5000, startMonth: START });
    throwsPlanError(bad({ balance: -5, apr: 10, minPayment: 100 }), 'INVALID_DEBT');
    throwsPlanError(bad({ balance: 500, apr: 150, minPayment: 100 }), 'INVALID_DEBT');
    throwsPlanError(bad({ balance: 500, apr: 10, minPayment: 0 }), 'INVALID_DEBT');
    throwsPlanError(() => buildPlan(DEMO, { budget: 30000, startMonth: '2027-1' }), 'INVALID_MONTH');
    throwsPlanError(() => buildPlan(DEMO, { budget: 0, startMonth: START }), 'INVALID_BUDGET');
  });
});
