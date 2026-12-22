import { PlanError } from './PlanError.js';
import { toPaise, monthlyInterest, formatPaise } from './money.js';
import { MAX_MONTHS } from './simulate.js';

const MAX_RUPEES = 1e9; // ₹100 crore: far above any personal debt, keeps paise math exact

// Checks the debts and converts them to paise. Debts with nothing left to pay are skipped.
export function prepareDebts(rawDebts) {
  if (!Array.isArray(rawDebts) || rawDebts.length === 0) {
    throw new PlanError('NO_DEBTS', 'Add at least one debt before building a plan.');
  }

  const debts = rawDebts.map((d, i) => {
    const name = String(d.name ?? `Debt ${i + 1}`);
    const balance = Number(d.balance);
    const apr = Number(d.apr);
    const minPayment = Number(d.minPayment);
    if (!Number.isFinite(balance) || balance < 0 || balance > MAX_RUPEES) {
      throw new PlanError('INVALID_DEBT', `${name}: balance must be between ₹0 and ₹100 crore.`);
    }
    if (!Number.isFinite(apr) || apr < 0 || apr > 100) {
      throw new PlanError('INVALID_DEBT', `${name}: APR must be between 0% and 100%.`);
    }
    if (!Number.isFinite(minPayment) || minPayment <= 0 || minPayment > MAX_RUPEES) {
      throw new PlanError('INVALID_DEBT', `${name}: minimum payment must be more than ₹0.`);
    }
    return {
      id: String(d.id ?? i),
      name,
      type: d.type,
      balance: toPaise(balance),
      apr,
      minPayment: toPaise(minPayment),
    };
  });

  const open = debts.filter((d) => d.balance > 0);
  if (open.length === 0) {
    throw new PlanError('NO_DEBTS', 'All your debts have a zero balance. Nothing left to plan.');
  }
  return open;
}

export const sumOf = (debts, key) => debts.reduce((total, d) => total + d[key], 0);

export function checkBudget(debts, budget) {
  if (!Number.isInteger(budget) || budget <= 0) {
    throw new PlanError('INVALID_BUDGET', 'Monthly budget must be more than ₹0.');
  }
  const minimums = sumOf(debts, 'minPayment');
  if (budget < minimums) {
    throw new PlanError(
      'BUDGET_BELOW_MINIMUMS',
      `Your budget of ${formatPaise(budget)} is below your minimum payments, which add up to ${formatPaise(minimums)}. Raise the budget to at least ${formatPaise(minimums)}.`,
      { budget: budget / 100, totalMinimums: minimums / 100 },
    );
  }
}

// A debt "grows" when its minimum does not even cover one month of interest.
// It only shrinks once extra money reaches it.
export function growingDebts(debts) {
  return debts
    .map((d) => ({ debt: d, interest: monthlyInterest(d.balance, d.apr) }))
    .filter(({ debt, interest }) => debt.minPayment < interest);
}

function describeGrowing({ debt, interest }) {
  return `${debt.name}: minimum ${formatPaise(debt.minPayment)} is less than its first month's interest of ${formatPaise(interest)}`;
}

// With a budget equal to the minimums there is no extra money at the start. Extra only
// appears when some debt closes and frees its minimum. If every debt is growing, none of
// them ever closes, so the growing ones never get extra and the plan can never finish.
export function checkStuckDebts(debts, budget) {
  const growing = growingDebts(debts);
  if (growing.length === 0) return;
  const extra = budget - sumOf(debts, 'minPayment');
  if (extra === 0 && growing.length === debts.length) {
    const names = growing.map((g) => g.debt.name).join(', ');
    throw new PlanError(
      'DEBT_NEVER_SHRINKS',
      `${names} will never be paid off: the minimum does not cover the monthly interest and your budget has no extra money for it. Raise your budget above the minimums, or raise the minimum payment.`,
      { debts: growing.map(describeGrowing) },
    );
  }
}

// Builds the error for a simulation that hit MAX_MONTHS, naming growing debts if any.
export function tooLongError(debts) {
  const growing = growingDebts(debts);
  const hint =
    growing.length > 0
      ? ` ${growing.map((g) => g.debt.name).join(', ')} ${growing.length === 1 ? 'has' : 'have'} a minimum below the monthly interest, so the balance grows until extra money reaches it.`
      : '';
  return new PlanError(
    'TOO_LONG',
    `At this budget your debts won't be paid off within 50 years (${MAX_MONTHS} months). Try a higher monthly budget.${hint}`,
    growing.length > 0 ? { debts: growing.map(describeGrowing) } : undefined,
  );
}
