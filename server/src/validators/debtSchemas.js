import { z } from 'zod';
import { DEBT_TYPES } from '../models/Debt.js';
import { rupees } from './common.js';

export const debtSchema = z.object({
  name: z
    .string({ error: 'Name is required' })
    .trim()
    .min(2, 'Name must be at least 2 characters')
    .max(60, 'Name can be at most 60 characters'),
  type: z.enum(DEBT_TYPES, { error: 'Pick a debt type from the list' }),
  balance: rupees('Balance').min(0, 'Balance cannot be negative'),
  apr: z
    .number({ error: 'APR must be a number' })
    .min(0, 'APR cannot be negative')
    .max(100, 'APR must be 100% or less'),
  minPayment: rupees('Minimum payment').min(1, 'Minimum payment must be at least ₹1'),
  note: z.string().trim().max(200, 'Note can be at most 200 characters').optional().default(''),
});
