import { rateLimit } from 'express-rate-limit';
import { ApiError } from '../utils/ApiError.js';

// Slows down password guessing: `limit` login/register attempts per IP every 15 minutes.
export function authLimiter(limit) {
  return rateLimit({
    windowMs: 15 * 60 * 1000,
    limit,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    handler: (_req, _res, next) =>
      next(new ApiError(429, 'Too many attempts. Please wait 15 minutes and try again')),
  });
}
