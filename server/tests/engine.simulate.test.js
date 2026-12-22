import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { buildPlan } from '../src/engine/index.js';
import { monthlyInterest, toPaise, formatPaise } from '../src/engine/money.js';
import { addMonths, monthsBetween, nextMonthOf, isMonth } from '../src/engine/months.js';
import { simulateOrder } from '../src/engine/simulate.js';

const START = '2027-01';
const paise = (rupees) => Math.round(rupees * 100);

// Runs one fixed priority order and returns the described plan for that strategy.
const planFor = (debts, budget, strategy = 'avalanche') =>
  buildPlan(debts, { budget, startMonth: START }).strategies[strategy];

describe('engine: money and months helpers', () => {
  it('rounds monthly interest to the nearest paisa', () => {
    // ₹85,000 at 42% APR: 85,000 x 0.035 = ₹2,975.00
    assert.equal(monthlyInterest(toPaise(85000), 42), 297500);
    // ₹151 at 12%: ₹1.51 exactly
    assert.equal(monthlyInterest(15100, 12), 151);
    // ₹1,234.56 at 10.5%: 123456 x 0.00875 = 1080.24 paise, rounds to 1080
    assert.equal(monthlyInterest(123456, 10.5), 1080);
  });

  it('converts rupees to integer paise without float noise', () => {
    assert.equal(toPaise(0.1 + 0.2), 30);
    assert.equal(toPaise(8884.88), 888488);
  });

  it('formats rupees the Indian way', () => {
    assert.equal(formatPaise(12345600), '₹1,23,456');
    assert.equal(formatPaise(297550), '₹2,975.50');
  });

  it('adds and counts calendar months across years', () => {
    assert.equal(addMonths('2027-11', 3), '2028-02');
    assert.equal(addMonths('2027-01', 0), '2027-01');
    assert.equal(monthsBetween('2027-01', '2027-12'), 12);
    assert.equal(monthsBetween('2027-05', '2027-04'), 0);
    assert.equal(nextMonthOf(new Date(2026, 11, 22)), '2027-01');
    assert.equal(isMonth('2027-13'), false);
    assert.equal(isMonth('2027-09'), true);
  });
});

describe('engine: one month at a time', () => {
  it('matches a hand-worked ₹10,000 loan at 12% paid ₹5,000 a month', () => {
    // Month 1: interest 100.00 -> 10,100 - 5,000 = 5,100
    // Month 2: interest  51.00 ->  5,151 - 5,000 =   151
    // Month 3: interest   1.51 ->    152.51 paid, closed
    const result = planFor([{ id: 'a', name: 'Loan', balance: 10000, apr: 12, minPayment: 5000 }], 5000);

    assert.equal(result.monthsToDebtFree, 3);
    assert.equal(result.debtFreeDate, '2027-03');
    assert.equal(result.totalInterest, 152.51);
    assert.equal(result.totalPaid, 10152.51);
    assert.deepEqual(
      result.schedule.map((row) => row.debts[0]),
      [
        { debtId: 'a', interest: 100, payment: 5000, balance: 5100 },
        { debtId: 'a', interest: 51, payment: 5000, balance: 151 },
        { debtId: 'a', interest: 1.51, payment: 152.51, balance: 0 },
      ],
    );
    assert.deepEqual(
      result.series.map((p) => p.balance),
      [10000, 5100, 151, 0],
    );
  });

  for (const [principal, apr, months] of [
    [100000, 12, 12],
    [500000, 10.5, 60],
  ]) {
    it(`matches the standard EMI schedule: ₹${principal} at ${apr}% for ${months} months`, () => {
      const r = apr / 1200;
      const emi = (principal * r * (1 + r) ** months) / ((1 + r) ** months - 1);
      const payment = Math.ceil(emi * 100) / 100; // a bank rounds the EMI up to the paisa
      const result = planFor(
        [{ id: 'l', name: 'Loan', balance: principal, apr, minPayment: payment }],
        payment,
      );

      assert.equal(result.monthsToDebtFree, months);

      // Textbook schedule with unrounded interest, same EMI
      let balance = principal;
      let referenceInterest = 0;
      result.schedule.forEach((row, i) => {
        const interest = balance * r;
        referenceInterest += interest;
        const diffPaise = Math.abs(paise(row.debts[0].interest) - interest * 100);
        assert.ok(diffPaise <= 1, `month ${i + 1} interest is off by ${diffPaise.toFixed(3)} paise`);
        balance = Math.max(0, balance + interest - payment);
      });

      // Total interest: within 1 paisa per month of the unrounded schedule
      assert.ok(Math.abs(paise(result.totalInterest) - referenceInterest * 100) <= months);
      // and within ₹1 of the closed-form formula n x EMI - P
      assert.ok(Math.abs(result.totalInterest - (months * emi - principal)) < 1);
    });
  }

  it('rolls a closed debt’s minimum over to the next target (rollover)', () => {
    // A closes in month 1 with its own minimum. From month 2, B gets B's minimum + A's.
    const debts = [
      { id: 'a', name: 'A', balance: 1000, apr: 0, minPayment: 1000 },
      { id: 'b', name: 'B', balance: 10000, apr: 0, minPayment: 1000 },
    ];
    const result = planFor(debts, 2000);
    const paymentsToB = result.schedule.map((row) => row.debts.find((d) => d.debtId === 'b').payment);

    assert.deepEqual(paymentsToB, [1000, 2000, 2000, 2000, 2000, 1000]);
    assert.equal(result.monthsToDebtFree, 6);
    assert.deepEqual(
      result.payoffOrder.map((p) => [p.debtId, p.month]),
      [
        ['a', 1],
        ['b', 6],
      ],
    );
  });

  it('spills money left over from a closed target to the next one in the same month', () => {
    // Month 1: after interest and minimums A owes 1,012.50 and B owes 9,541.67, with 2,000 extra.
    // 1,012.50 closes A and the other 987.50 spills to B: B pays 500 + 987.50 = 1,487.50.
    const debts = [
      { id: 'a', name: 'A', balance: 1500, apr: 10, minPayment: 500 },
      { id: 'b', name: 'B', balance: 10000, apr: 5, minPayment: 500 },
    ];
    const result = planFor(debts, 3000);
    const month1 = result.schedule[0].debts;
    const a = month1.find((d) => d.debtId === 'a');
    const b = month1.find((d) => d.debtId === 'b');

    // A: 1,500 + 12.50 interest, all paid. B: 10,000 + 41.67 interest - 1,487.50 paid
    assert.equal(a.payment, 1512.5);
    assert.equal(a.balance, 0);
    assert.equal(b.payment, 3000 - 1512.5);
    assert.equal(paise(b.balance), 1000000 + 4167 - 148750);
    assert.equal(result.schedule[0].totalPaid, 3000);
  });

  it('spends the full budget every month except the last', () => {
    const debts = [
      { id: 'a', name: 'Card', balance: 85000, apr: 42, minPayment: 4250 },
      { id: 'b', name: 'Loan', balance: 240000, apr: 14, minPayment: 8200 },
    ];
    const result = planFor(debts, 20000);
    const totals = result.schedule.map((row) => row.totalPaid);
    assert.ok(totals.slice(0, -1).every((t) => t === 20000));
    assert.ok(totals.at(-1) <= 20000);
    // So months = ceil(total paid / budget)
    assert.equal(result.monthsToDebtFree, Math.ceil(result.totalPaid / 20000));
  });

  it('closes a debt with its minimum when the balance is below the minimum', () => {
    const ctx = {
      debts: [{ id: 'x', name: 'X', balance: 30000, apr: 0, minPayment: 50000 }],
      budget: 50000,
      maxMonths: 600,
    };
    const state = simulateOrder(ctx, [0], { record: true });
    assert.equal(state.month, 1);
    assert.equal(state.paid, 30000);
    assert.equal(state.rows[0].items[0].payment, 30000);
  });
});
