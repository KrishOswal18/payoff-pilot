import { PlanError } from './PlanError.js';
import { toPaise, toRupees, ceilToHundredRupees, monthlyInterest } from './money.js';
import { addMonths, isMonth, monthsBetween } from './months.js';
import { MAX_MONTHS, simulateOrder, simulateMinimumsOnly, scoreOf, compareScores } from './simulate.js';
import { avalancheOrder, snowballOrder, STRATEGIES } from './strategies.js';
import { smartSearch, SMART_SEARCH_LIMIT } from './smartSearch.js';
import { prepareDebts, checkBudget, checkStuckDebts, tooLongError, sumOf } from './guards.js';

// Public functions take rupees and return rupees. Everything in between is paise.

function checkStartMonth(startMonth) {
  if (!isMonth(startMonth)) {
    throw new PlanError('INVALID_MONTH', 'Start month must look like 2027-01.');
  }
}

function makeContext(rawDebts, budgetRupees) {
  const debts = prepareDebts(rawDebts);
  const budget = toPaise(budgetRupees);
  checkBudget(debts, budget);
  checkStuckDebts(debts, budget);
  return { debts, budget, maxMonths: MAX_MONTHS };
}

const run = (ctx, order, record = false) => ({ order, state: simulateOrder(ctx, order, { record }) });

// Runs one strategy. Smart also returns its search stats.
function runStrategy(ctx, strategy, record) {
  const avalanche = avalancheOrder(ctx.debts);
  if (strategy === 'avalanche') return run(ctx, avalanche, record);
  if (strategy === 'snowball') return run(ctx, snowballOrder(ctx.debts), record);

  if (ctx.debts.length > SMART_SEARCH_LIMIT) {
    return {
      ...run(ctx, avalanche, record),
      search: {
        skipped: true,
        reason: `You have ${ctx.debts.length} debts. Smart tries every order for up to ${SMART_SEARCH_LIMIT} debts, so it uses the Avalanche order here.`,
      },
    };
  }
  const seeds = [run(ctx, avalanche), run(ctx, snowballOrder(ctx.debts))];
  const { order, stats } = smartSearch(ctx, { seeds, childOrder: avalanche });
  if (!order) throw tooLongError(ctx.debts);
  return { ...run(ctx, order, record), search: { skipped: false, ...stats } };
}

// Turns a finished simulation into the JSON the API sends back.
function describe(ctx, { order, state }, startMonth, { includeSchedule }) {
  const { debts } = ctx;
  const dateOf = (month) => addMonths(startMonth, month - 1);
  const position = new Map(order.map((debtIndex, pos) => [debtIndex, pos]));

  const payoffOrder = debts
    .map((debt, i) => ({ debtId: debt.id, name: debt.name, month: state.closedAt[i], index: i }))
    .sort((a, b) => a.month - b.month || position.get(a.index) - position.get(b.index))
    .map(({ debtId, name, month }) => ({ debtId, name, month, date: dateOf(month) }));

  const result = {
    priority: order.map((i) => debts[i].id),
    monthsToDebtFree: state.month,
    debtFreeDate: dateOf(state.month),
    totalInterest: toRupees(state.interest),
    totalPaid: toRupees(state.paid),
    payoffOrder,
  };

  if (includeSchedule && state.rows) {
    result.schedule = state.rows.map((row) => {
      const items = [];
      row.items.forEach((item, i) => {
        if (item) {
          items.push({
            debtId: debts[i].id,
            interest: toRupees(item.interest),
            payment: toRupees(item.payment),
            balance: toRupees(item.balance),
          });
        }
      });
      return {
        month: row.month,
        date: dateOf(row.month),
        totalPaid: toRupees(row.items.reduce((sum, item) => sum + (item ? item.payment : 0), 0)),
        totalBalance: toRupees(row.items.reduce((sum, item) => sum + (item ? item.balance : 0), 0)),
        debts: items,
      };
    });
    // Compact series for the chart: total balance at the end of each month (month 0 = today)
    result.series = [
      { month: 0, balance: toRupees(sumOf(debts, 'balance')) },
      ...result.schedule.map((row) => ({ month: row.month, balance: row.totalBalance })),
    ];
  }
  return result;
}

function describeBaseline(ctx, startMonth) {
  const base = simulateMinimumsOnly(ctx);
  return {
    paysOff: !base.capped,
    monthsToDebtFree: base.capped ? null : base.months,
    debtFreeDate: base.capped ? null : addMonths(startMonth, base.months - 1),
    totalInterest: base.capped ? null : toRupees(base.interest),
    series: base.series.map((balance, month) => ({ month, balance: toRupees(balance) })),
  };
}

const sameNumbers = (a, b) => compareScores(scoreOf(a.state).slice(0, 2), scoreOf(b.state).slice(0, 2)) === 0;

/**
 * Builds the full plan: all three strategies, the minimum-only baseline and which is best.
 * @param rawDebts [{ id, name, balance, apr, minPayment }] in rupees and APR %
 * @param options { budget (rupees per month), startMonth ("YYYY-MM"), includeSchedule }
 */
export function buildPlan(rawDebts, { budget, startMonth, includeSchedule = true }) {
  checkStartMonth(startMonth);
  const ctx = makeContext(rawDebts, budget);

  const runs = {};
  for (const strategy of STRATEGIES) {
    runs[strategy] = runStrategy(ctx, strategy, includeSchedule);
    if (runs[strategy].state.capped) throw tooLongError(ctx.debts);
  }

  const baseline = describeBaseline(ctx, startMonth);
  const strategies = {};
  for (const strategy of STRATEGIES) {
    const described = describe(ctx, runs[strategy], startMonth, { includeSchedule });
    strategies[strategy] = {
      strategy,
      ...described,
      interestSaved: baseline.paysOff
        ? toRupees(toPaise(baseline.totalInterest) - runs[strategy].state.interest)
        : null,
      monthsSaved: baseline.paysOff ? baseline.monthsToDebtFree - described.monthsToDebtFree : null,
    };
  }

  // Be honest when the search found nothing better than a simple rule.
  const smart = strategies.smart;
  smart.search = runs.smart.search;
  smart.sameAs = sameNumbers(runs.smart, runs.avalanche)
    ? 'avalanche'
    : sameNumbers(runs.smart, runs.snowball)
      ? 'snowball'
      : null;

  // Best = lowest interest, then fewest months. On a tie the simpler rule wins the badge.
  const best = STRATEGIES.reduce((winner, s) =>
    compareScores(scoreOf(runs[s].state), scoreOf(runs[winner].state)) < 0 ? s : winner,
  );

  return {
    budget: toRupees(ctx.budget),
    startMonth,
    debtCount: ctx.debts.length,
    totalBalance: toRupees(sumOf(ctx.debts, 'balance')),
    totalMinimums: toRupees(sumOf(ctx.debts, 'minPayment')),
    extraPerMonth: toRupees(ctx.budget - sumOf(ctx.debts, 'minPayment')),
    debts: ctx.debts.map((d) => ({ id: d.id, name: d.name, type: d.type })),
    best,
    strategies,
    baseline,
  };
}

// The same plan with `extra` more each month. Used by the what-if slider.
export function whatIf(rawDebts, { budget, extra, strategy = 'smart', startMonth }) {
  checkStartMonth(startMonth);
  if (!STRATEGIES.includes(strategy)) {
    throw new PlanError('INVALID_STRATEGY', `Strategy must be one of: ${STRATEGIES.join(', ')}.`);
  }
  if (!Number.isFinite(extra) || extra < 0) {
    throw new PlanError('INVALID_EXTRA', 'Extra amount must be ₹0 or more.');
  }
  const summarise = (amount) => {
    const ctx = makeContext(rawDebts, amount);
    const result = runStrategy(ctx, strategy, false);
    if (result.state.capped) throw tooLongError(ctx.debts);
    return { budget: toRupees(ctx.budget), ...describe(ctx, result, startMonth, { includeSchedule: false }) };
  };

  const current = summarise(budget);
  const boosted = summarise(budget + extra);
  return {
    strategy,
    extra,
    current,
    boosted,
    monthsSaved: current.monthsToDebtFree - boosted.monthsToDebtFree,
    interestSaved: toRupees(toPaise(current.totalInterest) - toPaise(boosted.totalInterest)),
  };
}

/**
 * Finds the smallest monthly budget (a multiple of ₹100) that clears all debts by
 * `targetMonth`. Months-to-debt-free never goes up when the budget goes up, so binary
 * search works.
 */
export function findBudgetForTarget(rawDebts, { targetMonth, startMonth, strategy = 'smart' }) {
  checkStartMonth(startMonth);
  if (!isMonth(targetMonth)) {
    throw new PlanError('INVALID_MONTH', 'Target month must look like 2028-06.');
  }
  if (!STRATEGIES.includes(strategy)) {
    throw new PlanError('INVALID_STRATEGY', `Strategy must be one of: ${STRATEGIES.join(', ')}.`);
  }
  const debts = prepareDebts(rawDebts);
  const targetMonths = monthsBetween(startMonth, targetMonth);
  if (targetMonths < 1) {
    return {
      possible: false,
      reason: `The target ${targetMonth} is before your first payment month (${startMonth}). Pick a later month.`,
    };
  }
  if (targetMonths > MAX_MONTHS) {
    throw new PlanError('TARGET_TOO_FAR', 'Pick a target within 50 years of the start month.');
  }

  const monthsAt = (budget) => {
    const ctx = { debts, budget, maxMonths: MAX_MONTHS };
    const { state } = runStrategy(ctx, strategy, false);
    return state.capped ? Infinity : state.month;
  };

  const minimums = sumOf(debts, 'minPayment');
  // Upper bound: enough to clear every debt, interest included, in the very first month.
  const firstMonthTotal = debts.reduce((sum, d) => sum + d.balance + monthlyInterest(d.balance, d.apr), 0);
  let low = ceilToHundredRupees(minimums);
  let high = Math.max(low, ceilToHundredRupees(firstMonthTotal));
  const steps = { evaluated: 0 };
  const count = (budget) => {
    steps.evaluated += 1;
    return monthsAt(budget);
  };

  let result;
  if (count(low) <= targetMonths) {
    result = { budget: low, limitedByMinimums: true };
  } else {
    // Invariant: low misses the target, high meets it.
    while (high - low > 10000) {
      const mid = low + Math.floor((high - low) / 20000) * 10000;
      if (count(mid) <= targetMonths) high = mid;
      else low = mid;
    }
    result = { budget: high, limitedByMinimums: false };
  }

  const months = monthsAt(result.budget);
  return {
    possible: true,
    strategy,
    targetMonth,
    targetMonths,
    budget: toRupees(result.budget),
    limitedByMinimums: result.limitedByMinimums,
    monthsToDebtFree: months,
    debtFreeDate: addMonths(startMonth, months - 1),
    totalMinimums: toRupees(minimums),
    budgetsTried: steps.evaluated,
  };
}
