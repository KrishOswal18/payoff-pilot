import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { buildPlan, SMART_SEARCH_LIMIT } from '../src/engine/index.js';
import { prepareDebts } from '../src/engine/guards.js';
import { simulateOrder, MAX_MONTHS } from '../src/engine/simulate.js';
import { avalancheOrder, snowballOrder } from '../src/engine/strategies.js';
import { DEMO_DEBTS } from '../src/demoDebts.js';

const START = '2027-01';

// The same debts the demo account gets, with short ids
const DEMO = DEMO_DEBTS.map((d, i) => ({ ...d, id: ['card', 'personal', 'education', 'bike', 'phone'][i] }));

// Tries every possible order directly, without the search. Slow but obviously correct.
function bruteForceBestInterest(rawDebts, budgetRupees) {
  const debts = prepareDebts(rawDebts);
  const ctx = { debts, budget: Math.round(budgetRupees * 100), maxMonths: MAX_MONTHS };
  let best = Infinity;
  const permute = (rest, order) => {
    if (rest.length === 0) {
      const state = simulateOrder(ctx, order);
      if (!state.capped) best = Math.min(best, state.interest);
      return;
    }
    rest.forEach((i) =>
      permute(
        rest.filter((j) => j !== i),
        [...order, i],
      ),
    );
  };
  permute(
    debts.map((_, i) => i),
    [],
  );
  return best / 100;
}

describe('engine: avalanche and snowball', () => {
  const debts = [
    { id: 'card', name: 'Card', balance: 50000, apr: 36, minPayment: 2000 },
    { id: 'phone', name: 'Phone EMI', balance: 5000, apr: 12, minPayment: 500 },
    { id: 'loan', name: 'Loan', balance: 20000, apr: 18, minPayment: 1000 },
  ];

  it('avalanche targets the highest APR first, snowball the smallest balance first', () => {
    const plan = buildPlan(debts, { budget: 6000, startMonth: START });
    assert.deepEqual(plan.strategies.avalanche.priority, ['card', 'loan', 'phone']);
    assert.deepEqual(plan.strategies.snowball.priority, ['phone', 'loan', 'card']);
    assert.equal(plan.strategies.snowball.payoffOrder[0].debtId, 'phone');
    const closed = Object.fromEntries(plan.strategies.avalanche.payoffOrder.map((p) => [p.debtId, p.month]));
    assert.ok(closed.card < closed.loan); // the costly card goes before the cheaper loan
  });

  it('avalanche pays less interest than snowball when the big debt is the costly one', () => {
    const plan = buildPlan(debts, { budget: 6000, startMonth: START });
    assert.ok(plan.strategies.avalanche.totalInterest < plan.strategies.snowball.totalInterest);
    assert.equal(plan.best, 'avalanche');
  });

  it('breaks ties: avalanche by smaller balance, snowball by higher APR', () => {
    const tied = prepareDebts([
      { id: 'a', name: 'A', balance: 9000, apr: 20, minPayment: 100 },
      { id: 'b', name: 'B', balance: 3000, apr: 20, minPayment: 100 },
      { id: 'c', name: 'C', balance: 3000, apr: 30, minPayment: 100 },
    ]);
    assert.deepEqual(avalancheOrder(tied), [2, 1, 0]); // C (30%), then B (smaller than A)
    assert.deepEqual(snowballOrder(tied), [2, 1, 0]); // C and B both ₹3,000: C has the higher APR
  });

  it('reports interest and months saved against paying minimums only', () => {
    const plan = buildPlan(DEMO, { budget: 30000, startMonth: START });
    const { avalanche } = plan.strategies;
    assert.equal(plan.baseline.paysOff, true);
    assert.ok(avalanche.interestSaved > 0);
    assert.ok(avalanche.monthsSaved > 0);
    assert.equal(
      Math.round((avalanche.totalInterest + avalanche.interestSaved) * 100),
      Math.round(plan.baseline.totalInterest * 100),
    );
  });

  it('marks the baseline as never paying off when a minimum is below the interest', () => {
    // Minimum ₹500 against ₹1,000 monthly interest: minimums alone never clear it,
    // but the extra money in a real plan does.
    const plan = buildPlan([{ id: 'x', name: 'Old card', balance: 30000, apr: 40, minPayment: 500 }], {
      budget: 3000,
      startMonth: START,
    });
    assert.equal(plan.baseline.paysOff, false);
    assert.equal(plan.strategies.avalanche.interestSaved, null);
    assert.ok(plan.strategies.avalanche.monthsToDebtFree < 20);
  });
});

describe('engine: smart search', () => {
  it('finds the true minimum interest over every order (checked by brute force)', () => {
    const cases = [
      [DEMO, 26000],
      [DEMO, 40000],
      [
        [
          { id: 'a', name: 'A', balance: 16100, apr: 12, minPayment: 1100 },
          { id: 'b', name: 'B', balance: 4900, apr: 36, minPayment: 4000 },
          { id: 'c', name: 'C', balance: 3400, apr: 41, minPayment: 500 },
          { id: 'd', name: 'D', balance: 13400, apr: 12, minPayment: 4500 },
        ],
        10600,
      ],
    ];
    for (const [debts, budget] of cases) {
      const plan = buildPlan(debts, { budget, startMonth: START, includeSchedule: false });
      assert.equal(plan.strategies.smart.totalInterest, bruteForceBestInterest(debts, budget));
      assert.ok(plan.strategies.smart.totalInterest <= plan.strategies.avalanche.totalInterest);
      assert.ok(plan.strategies.smart.totalInterest <= plan.strategies.snowball.totalInterest);
    }
  });

  it('says honestly when Smart is the same as Avalanche (demo data)', () => {
    const plan = buildPlan(DEMO, { budget: 30000, startMonth: START });
    assert.equal(plan.strategies.smart.sameAs, 'avalanche');
    assert.equal(plan.strategies.smart.totalInterest, plan.strategies.avalanche.totalInterest);
    assert.equal(plan.best, 'avalanche'); // on a tie the simpler rule gets the badge
  });

  it('beats Avalanche on a crafted case where two debts share an APR', () => {
    // Same APR, so Avalanche falls back to "smaller balance first". Paying the bigger one
    // first makes the paisa rounding land differently and saves 1 paisa. Tiny, but real:
    // this is the kind of case where a rule of thumb is not the optimum.
    const debts = [
      { id: 'small', name: 'Small', balance: 5600, apr: 32, minPayment: 2200 },
      { id: 'big', name: 'Big', balance: 16200, apr: 32, minPayment: 5300 },
    ];
    const plan = buildPlan(debts, { budget: 9500, startMonth: START });
    assert.equal(plan.strategies.avalanche.totalInterest, 1024.17);
    assert.equal(plan.strategies.smart.totalInterest, 1024.16);
    assert.deepEqual(plan.strategies.smart.priority, ['big', 'small']);
    assert.equal(plan.strategies.smart.sameAs, null);
    assert.equal(plan.best, 'smart');
    assert.equal(bruteForceBestInterest(debts, 9500), 1024.16);
  });

  it('prunes branches and stays fast with 8 debts', () => {
    const debts = Array.from({ length: 8 }, (_, i) => ({
      id: `d${i}`,
      name: `Debt ${i + 1}`,
      balance: 20000 + i * 17000,
      apr: 8 + ((i * 7) % 30),
      minPayment: 1500 + i * 200,
    }));
    const plan = buildPlan(debts, { budget: 30000, startMonth: START, includeSchedule: false });
    const { search } = plan.strategies.smart;

    assert.equal(search.skipped, false);
    assert.equal(search.totalOrders, 40320);
    assert.ok(search.branchesPruned > 0);
    assert.ok(search.ordersEvaluated < search.totalOrders);
    assert.ok(search.searchMs < 1000, `search took ${search.searchMs} ms`);
  });

  it(`falls back to the Avalanche order above ${SMART_SEARCH_LIMIT} debts and says so`, () => {
    const debts = Array.from({ length: SMART_SEARCH_LIMIT + 1 }, (_, i) => ({
      id: `d${i}`,
      name: `Debt ${i + 1}`,
      balance: 10000 + i * 1000,
      apr: 10 + i,
      minPayment: 500,
    }));
    const plan = buildPlan(debts, { budget: 9000, startMonth: START, includeSchedule: false });
    assert.equal(plan.strategies.smart.search.skipped, true);
    assert.match(plan.strategies.smart.search.reason, /Avalanche order/);
    assert.deepEqual(plan.strategies.smart.priority, plan.strategies.avalanche.priority);
    assert.equal(plan.strategies.smart.sameAs, 'avalanche');
  });
});
