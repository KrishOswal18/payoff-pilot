import { Debt } from '../models/Debt.js';
import { ApiError } from '../utils/ApiError.js';

export const MAX_DEBTS = 25;
const caseInsensitive = { locale: 'en', strength: 2 };

// Every query includes the logged-in user, so one person can never see or change
// another person's debt. A debt that exists but belongs to someone else gets the same
// 404 as one that does not exist, so ids cannot be probed.
async function findOwnDebt(req) {
  const debt = await Debt.findOne({ _id: req.valid.params.id, user: req.user._id });
  if (!debt) throw new ApiError(404, 'Debt not found');
  return debt;
}

async function assertNameFree(req, name, exceptId) {
  const filter = { user: req.user._id, name, ...(exceptId && { _id: { $ne: exceptId } }) };
  if (await Debt.exists(filter).collation(caseInsensitive)) {
    throw new ApiError(409, `You already have a debt called "${name}"`, [
      { field: 'name', message: 'Pick a different name' },
    ]);
  }
}

// GET /api/debts
export async function listDebts(req, res) {
  const debts = await Debt.find({ user: req.user._id }).sort({ createdAt: 1, _id: 1 });
  res.json({ debts });
}

// POST /api/debts
export async function createDebt(req, res) {
  if ((await Debt.countDocuments({ user: req.user._id })) >= MAX_DEBTS) {
    throw new ApiError(400, `You can track up to ${MAX_DEBTS} debts. Delete a paid-off one first`);
  }
  await assertNameFree(req, req.body.name);
  const debt = await Debt.create({ ...req.body, user: req.user._id });
  res.status(201).json({ debt });
}

// GET /api/debts/:id
export async function getDebt(req, res) {
  res.json({ debt: await findOwnDebt(req) });
}

// PUT /api/debts/:id (the whole debt is sent, like the edit form does)
export async function updateDebt(req, res) {
  const debt = await findOwnDebt(req);
  await assertNameFree(req, req.body.name, debt._id);
  debt.set(req.body);
  await debt.save();
  res.json({ debt });
}

// DELETE /api/debts/:id
export async function deleteDebt(req, res) {
  const debt = await findOwnDebt(req);
  await debt.deleteOne();
  res.status(204).end();
}
