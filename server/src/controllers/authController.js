import jwt from 'jsonwebtoken';
import { env } from '../config/env.js';
import { User } from '../models/User.js';
import { ApiError } from '../utils/ApiError.js';

function createToken(user) {
  return jwt.sign({ userId: user.id }, env.jwtSecret, { expiresIn: env.jwtExpiresIn });
}

// POST /api/auth/register
export async function register(req, res) {
  const { name, email, password } = req.body;

  if (await User.exists({ email })) {
    throw new ApiError(409, 'This email is already registered. Try logging in');
  }

  const user = await User.create({ name, email, password });
  res.status(201).json({ token: createToken(user), user });
}

// POST /api/auth/login
export async function login(req, res) {
  const { email, password } = req.body;
  const user = await User.findOne({ email }).select('+password');

  // One message for "no such email" and "wrong password", so the form does not reveal which
  if (!user || !(await user.checkPassword(password))) {
    throw new ApiError(401, 'Wrong email or password');
  }

  res.json({ token: createToken(user), user });
}

// GET /api/auth/me
export function getMe(req, res) {
  res.json({ user: req.user });
}
