import { monthlyInterest } from './money.js';

// Stop after 50 years. Anything longer is not a plan.
export const MAX_MONTHS = 600;

/*
 How one month works (all amounts in paise):
   1. Interest is added to every open debt, on its opening balance.
   2. The minimum is paid on every open debt (never more than it owes).
   3. Whatever is left of the budget (the "carry") goes to the current target debt.
      If the target closes and money is still left, it spills over to the next target
      in the same month.
 Minimums of closed debts are not spent anywhere else, so they automatically become
 part of the carry for the next target. That is the "rollover".

 The simulation is written as "pay targets one by one" instead of "loop over months",
 because the Smart search needs to pause right after a target closes, copy the state,
 and try each possible next target from there.
*/

// ctx = { debts: [{ id, name, balance, apr, minPayment }], budget, maxMonths }
export function createState(ctx, { record = false } = {}) {
  return {
    month: 0,
    balances: ctx.debts.map((d) => d.balance),
    closedAt: ctx.debts.map(() => 0), // month in which each debt was paid off (0 = still open)
    interest: 0, // total interest so far
    paid: 0, // total paid so far
    carry: null, // money left this month for targets; null = between months
    capped: false, // true if MAX_MONTHS was reached with debt still open
    rows: record ? [] : null, // month-by-month schedule, only when asked for
  };
}

export function cloneState(state) {
  return { ...state, balances: [...state.balances], closedAt: [...state.closedAt] };
}

// Steps 1 and 2 of a month.
function startMonth(ctx, state) {
  state.month += 1;
  const row = state.rows ? { month: state.month, items: [] } : null;
  let spent = 0;

  ctx.debts.forEach((debt, i) => {
    const opening = state.balances[i];
    if (opening === 0) {
      if (row) row.items.push(null);
      return;
    }
    const interest = monthlyInterest(opening, debt.apr);
    const owed = opening + interest;
    const payment = Math.min(debt.minPayment, owed);
    const closing = owed - payment;

    state.balances[i] = closing;
    state.interest += interest;
    state.paid += payment;
    spent += payment;
    if (closing === 0) state.closedAt[i] = state.month;
    if (row) row.items.push({ interest, payment, balance: closing });
  });

  state.carry = ctx.budget - spent;
  if (row) state.rows.push(row);
}

// Step 3 for one target: pay it as much of the carry as it needs.
function payExtra(state, target) {
  const amount = Math.min(state.carry, state.balances[target]);
  if (amount <= 0) return;

  state.balances[target] -= amount;
  state.carry -= amount;
  state.paid += amount;
  if (state.balances[target] === 0) state.closedAt[target] = state.month;
  if (state.rows) {
    const item = state.rows[state.rows.length - 1].items[target];
    item.payment += amount;
    item.balance = state.balances[target];
  }
}

// Keeps sending the extra money to `target` until it is paid off.
// Returns early (with state.capped = true) if that would take more than maxMonths.
// When the target closes in the middle of a month, state.carry keeps the money that is
// left, so the next target gets it in the same month (spillover).
export function payOffTarget(ctx, state, target) {
  while (state.balances[target] > 0) {
    if (state.carry === null) {
      if (state.month >= ctx.maxMonths) {
        state.capped = true;
        return;
      }
      startMonth(ctx, state);
      if (state.balances[target] === 0) return; // closed by its own minimum
    }
    payExtra(state, target);
    // Target still open means the carry was used up: this month is over
    if (state.balances[target] > 0) state.carry = null;
  }
}

// Runs a full simulation where the extra money follows `order` (a list of debt indexes).
export function simulateOrder(ctx, order, options) {
  const state = createState(ctx, options);
  for (const target of order) {
    payOffTarget(ctx, state, target);
    if (state.capped) break;
  }
  return state;
}

// The "minimum payments only" baseline: every debt pays just its own minimum and
// nothing is rolled over when a debt closes.
export function simulateMinimumsOnly(ctx) {
  const balances = ctx.debts.map((d) => d.balance);
  const closedAt = ctx.debts.map(() => 0);
  const series = [balances.reduce((a, b) => a + b, 0)];
  let interest = 0;
  let paid = 0;
  let month = 0;

  while (balances.some((b) => b > 0) && month < ctx.maxMonths) {
    month += 1;
    ctx.debts.forEach((debt, i) => {
      if (balances[i] === 0) return;
      const monthInterest = monthlyInterest(balances[i], debt.apr);
      const owed = balances[i] + monthInterest;
      const payment = Math.min(debt.minPayment, owed);
      balances[i] = owed - payment;
      interest += monthInterest;
      paid += payment;
      if (balances[i] === 0) closedAt[i] = month;
    });
    series.push(balances.reduce((a, b) => a + b, 0));
  }

  return { months: month, interest, paid, closedAt, capped: balances.some((b) => b > 0), series };
}

// Sort key for comparing two finished simulations: lower is better.
//   1. total interest  2. months to debt-free  3. sum of payoff months (debts closed earlier)
export function scoreOf(state) {
  return [state.interest, state.month, state.closedAt.reduce((a, b) => a + b, 0)];
}

export function compareScores(a, b) {
  for (let i = 0; i < a.length; i += 1) {
    if (a[i] !== b[i]) return a[i] - b[i];
  }
  return 0;
}
