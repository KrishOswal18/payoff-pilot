import jwt from 'jsonwebtoken';
import mongoose from 'mongoose';
import { env } from '../config/env.js';
import { User } from '../models/User.js';
import { ApiError } from '../utils/ApiError.js';

// Lets the request through only with a valid login token:
//   Authorization: Bearer <token>
// The logged-in user is then available as req.user
export async function requireAuth(req, _res, next) {
  const [type, token] = (req.headers.authorization || '').split(' ');
  if (type !== 'Bearer' || !token) {
    throw new ApiError(401, 'Please log in first');
  }

  let payload;
  try {
    payload = jwt.verify(token, env.jwtSecret);
  } catch {
    throw new ApiError(401, 'Your session has expired. Please log in again');
  }

  // A correctly signed token with no usable user id (e.g. from an older token format)
  if (!mongoose.isValidObjectId(payload?.userId)) {
    throw new ApiError(401, 'Your session has expired. Please log in again');
  }

  const user = await User.findById(payload.userId);
  if (!user) {
    throw new ApiError(401, 'Account not found. Please log in again');
  }

  req.user = user;
  next();
}
