import { Debt } from '../models/Debt.js';
import { SavedPlan } from '../models/SavedPlan.js';
import { buildPlan, whatIf, findBudgetForTarget, nextMonthOf } from '../engine/index.js';
import { ApiError } from '../utils/ApiError.js';

export const MAX_SAVED_PLANS = 20;

// The engine knows nothing about MongoDB, so the debts are turned into plain objects here.
async function loadDebts(user) {
  const debts = await Debt.find({ user: user._id }).sort({ createdAt: 1, _id: 1 }).lean();
  return debts.map((d) => ({
    id: d._id.toString(),
    name: d.name,
    type: d.type,
    balance: d.balance,
    apr: d.apr,
    minPayment: d.minPayment,
  }));
}

// Payments start next month unless the request says otherwise
const startOf = (body) => body.startMonth || nextMonthOf(new Date());

// POST /api/plan
export async function getPlan(req, res) {
  const debts = await loadDebts(req.user);
  res.json(buildPlan(debts, { budget: req.body.budget, startMonth: startOf(req.body) }));
}

// POST /api/plan/what-if
export async function getWhatIf(req, res) {
  const debts = await loadDebts(req.user);
  const { budget, extra, strategy } = req.body;
  res.json(whatIf(debts, { budget, extra, strategy, startMonth: startOf(req.body) }));
}

// POST /api/plan/target
export async function getTargetBudget(req, res) {
  const debts = await loadDebts(req.user);
  const { targetMonth, strategy } = req.body;
  res.json(findBudgetForTarget(debts, { targetMonth, strategy, startMonth: startOf(req.body) }));
}

// GET /api/plans
export async function listSavedPlans(req, res) {
  const plans = await SavedPlan.find({ user: req.user._id }).sort({ createdAt: -1, _id: -1 });
  res.json({ plans });
}

// POST /api/plans
// The server rebuilds the plan from the user's current debts instead of trusting numbers
// sent by the browser, so a saved plan always matches what the engine really says.
export async function savePlan(req, res) {
  if ((await SavedPlan.countDocuments({ user: req.user._id })) >= MAX_SAVED_PLANS) {
    throw new ApiError(400, `You can keep up to ${MAX_SAVED_PLANS} saved plans. Delete an old one first`);
  }
  const debts = await loadDebts(req.user);
  const plan = buildPlan(debts, {
    budget: req.body.budget,
    startMonth: startOf(req.body),
    includeSchedule: false,
  });
  const byId = new Map(debts.map((d) => [d.id, d]));

  const saved = await SavedPlan.create({
    user: req.user._id,
    name: req.body.name,
    budget: plan.budget,
    startMonth: plan.startMonth,
    totalBalance: plan.totalBalance,
    totalMinimums: plan.totalMinimums,
    best: plan.best,
    baselineInterest: plan.baseline.totalInterest,
    debts: plan.debts.map(({ id }) => {
      const { name, type, balance, apr, minPayment } = byId.get(id);
      return { name, type, balance, apr, minPayment };
    }),
    strategies: Object.values(plan.strategies).map((s) => ({
      strategy: s.strategy,
      monthsToDebtFree: s.monthsToDebtFree,
      debtFreeDate: s.debtFreeDate,
      totalInterest: s.totalInterest,
      totalPaid: s.totalPaid,
      interestSaved: s.interestSaved,
      sameAs: s.sameAs ?? null,
      payoffOrder: s.payoffOrder.map(({ name, month, date }) => ({ name, month, date })),
    })),
  });
  res.status(201).json({ plan: saved });
}

// DELETE /api/plans/:id
export async function deleteSavedPlan(req, res) {
  const result = await SavedPlan.deleteOne({ _id: req.valid.params.id, user: req.user._id });
  if (result.deletedCount === 0) throw new ApiError(404, 'Saved plan not found');
  res.status(204).end();
}
