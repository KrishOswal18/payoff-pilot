import { z } from 'zod';
import { STRATEGIES } from '../engine/index.js';
import { rupees, month } from './common.js';

const budget = rupees('Monthly budget').positive('Monthly budget must be more than ₹0');
const strategy = z.enum(STRATEGIES, { error: 'Strategy must be avalanche, snowball or smart' });

export const planSchema = z.object({
  budget,
  startMonth: month('Start month').optional(),
});

export const whatIfSchema = z.object({
  budget,
  extra: rupees('Extra amount', { max: 1e8 }).min(0, 'Extra amount cannot be negative'),
  strategy: strategy.default('smart'),
  startMonth: month('Start month').optional(),
});

export const targetSchema = z.object({
  targetMonth: month('Target month'),
  strategy: strategy.default('smart'),
  startMonth: month('Start month').optional(),
});

export const savePlanSchema = z.object({
  name: z
    .string({ error: 'Give the plan a name' })
    .trim()
    .min(2, 'Plan name must be at least 2 characters')
    .max(60, 'Plan name can be at most 60 characters'),
  budget,
  startMonth: month('Start month').optional(),
});
