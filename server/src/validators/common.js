import { z } from 'zod';
import mongoose from 'mongoose';

export const MONTH_PATTERN = /^\d{4}-(0[1-9]|1[0-2])$/;

// A rupee amount: a number with at most 2 decimal places (whole paise)
export const rupees = (label, { max = 1e9 } = {}) =>
  z
    .number({ error: `${label} must be a number` })
    .max(max, `${label} is too large`)
    .refine(
      (v) => Math.abs(v * 100 - Math.round(v * 100)) < 1e-6,
      `${label} can have at most 2 decimal places`,
    );

export const month = (label) =>
  z.string({ error: `${label} is required` }).regex(MONTH_PATTERN, `${label} must look like 2027-01`);

export const idParams = z.object({
  id: z.string().refine((id) => mongoose.isValidObjectId(id), 'Invalid id'),
});
