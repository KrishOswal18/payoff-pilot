import mongoose from 'mongoose';
import { cleanJSON } from './toJSON.js';

export const DEBT_TYPES = [
  'credit_card',
  'personal_loan',
  'education_loan',
  'vehicle_loan',
  'home_loan',
  'emi_bnpl',
  'other',
];

// At most 2 decimal places (whole paise)
const wholePaise = {
  validator: (value) => Math.abs(value * 100 - Math.round(value * 100)) < 1e-6,
  message: '{PATH} can have at most 2 decimal places',
};

// The zod schemas check requests first. These rules are a second layer, so bad data
// cannot get in even from a script that skips the API (like the seed).
const debtSchema = new mongoose.Schema(
  {
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    name: { type: String, required: true, trim: true, minlength: 2, maxlength: 60 },
    type: { type: String, enum: DEBT_TYPES, required: true, default: 'other' },
    balance: { type: Number, required: true, min: 0, max: 1e9, validate: wholePaise },
    apr: { type: Number, required: true, min: 0, max: 100 },
    minPayment: { type: Number, required: true, min: 1, max: 1e9, validate: wholePaise },
    note: { type: String, trim: true, maxlength: 200, default: '' },
  },
  { timestamps: true },
);

// Listing a user's debts is the most common query
debtSchema.index({ user: 1, createdAt: 1 });
// One name per debt per user (case-insensitive), so the payoff timeline is never ambiguous
debtSchema.index({ user: 1, name: 1 }, { unique: true, collation: { locale: 'en', strength: 2 } });

debtSchema.set('toJSON', cleanJSON);

export const Debt = mongoose.model('Debt', debtSchema);
