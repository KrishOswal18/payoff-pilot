import { z } from 'zod';

export const registerSchema = z.object({
  name: z.string({ error: 'Name is required' }).trim().min(2, 'Name must be at least 2 characters').max(50),
  email: z.email('Enter a valid email').trim().toLowerCase().max(254),
  password: z
    .string({ error: 'Password is required' })
    .min(8, 'Password must be at least 8 characters')
    .max(72, 'Password can be at most 72 characters'),
});

export const loginSchema = z.object({
  email: z.email('Enter a valid email').trim().toLowerCase(),
  password: z.string({ error: 'Enter your password' }).min(1, 'Enter your password'),
});
