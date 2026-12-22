import mongoose from 'mongoose';
import { cleanJSON } from './toJSON.js';

// A saved plan is a snapshot: the inputs and the headline numbers per strategy.
// The month-by-month schedule is not stored; it can always be rebuilt from the inputs.
const debtSnapshot = new mongoose.Schema(
  {
    name: { type: String, required: true },
    type: { type: String, required: true },
    balance: { type: Number, required: true },
    apr: { type: Number, required: true },
    minPayment: { type: Number, required: true },
  },
  { _id: false },
);

const strategySummary = new mongoose.Schema(
  {
    strategy: { type: String, enum: ['avalanche', 'snowball', 'smart'], required: true },
    monthsToDebtFree: { type: Number, required: true },
    debtFreeDate: { type: String, required: true },
    totalInterest: { type: Number, required: true },
    totalPaid: { type: Number, required: true },
    interestSaved: { type: Number, default: null },
    sameAs: { type: String, default: null },
    payoffOrder: [
      {
        _id: false,
        name: String,
        month: Number,
        date: String,
      },
    ],
  },
  { _id: false },
);

const savedPlanSchema = new mongoose.Schema(
  {
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    name: { type: String, required: true, trim: true, minlength: 2, maxlength: 60 },
    budget: { type: Number, required: true, min: 1 },
    startMonth: { type: String, required: true, match: /^\d{4}-(0[1-9]|1[0-2])$/ },
    totalBalance: { type: Number, required: true },
    totalMinimums: { type: Number, required: true },
    best: { type: String, enum: ['avalanche', 'snowball', 'smart'], required: true },
    baselineInterest: { type: Number, default: null },
    debts: { type: [debtSnapshot], required: true },
    strategies: { type: [strategySummary], required: true },
  },
  { timestamps: true },
);

savedPlanSchema.index({ user: 1, createdAt: -1 });

savedPlanSchema.set('toJSON', cleanJSON);

export const SavedPlan = mongoose.model('SavedPlan', savedPlanSchema);
