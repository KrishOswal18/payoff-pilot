import { Router } from 'express';
import { register, login, getMe } from '../controllers/authController.js';
import { requireAuth } from '../middleware/auth.js';
import { authLimiter } from '../middleware/rateLimit.js';
import { validate } from '../middleware/validate.js';
import { registerSchema, loginSchema } from '../validators/authSchemas.js';

export function authRoutes({ rateLimit }) {
  const router = Router();
  const limiter = authLimiter(rateLimit);

  router.post('/register', limiter, validate(registerSchema), register);
  router.post('/login', limiter, validate(loginSchema), login);
  router.get('/me', requireAuth, getMe);
  return router;
}
