import mongoose from 'mongoose';
import { PlanError } from '../engine/index.js';
import { ApiError } from '../utils/ApiError.js';

export function notFound(req, _res, next) {
  next(new ApiError(404, `Route not found: ${req.method} ${req.originalUrl}`));
}

// Every error in the app ends up here and is sent back in the same shape:
//   { "error": "message for people", "details": [ { "field": "...", "message": "..." } ] }
// Plan errors also carry a stable "code", e.g. BUDGET_BELOW_MINIMUMS.
export function errorHandler(err, _req, res, _next) {
  let status = err.status || 500;
  let message = err.message;
  let details = err.details;
  let code;

  if (err instanceof PlanError) {
    // The numbers are valid on their own but no plan can be built from them
    status = 422;
    code = err.code;
  } else if (err instanceof mongoose.Error.ValidationError) {
    // Second line of defence: a database rule was broken
    status = 400;
    message = 'Please check the highlighted fields';
    details = Object.values(err.errors).map((e) => ({ field: e.path, message: e.message }));
  } else if (err instanceof mongoose.Error.CastError) {
    status = 400;
    message = 'Invalid id';
  } else if (err.type === 'entity.parse.failed') {
    message = 'Request body is not valid JSON';
  } else if (err.type === 'entity.too.large') {
    message = 'Request body is too large';
  } else if (err.code === 11000) {
    // A unique index stopped a duplicate (two requests racing past our own check)
    status = 409;
    message = err.keyPattern?.email
      ? 'This email is already registered. Try logging in'
      : 'You already have a debt with this name';
  }

  // An unexpected crash: log it for us, but never show internal messages to users.
  if (status >= 500 && !(err instanceof ApiError)) {
    console.error(err);
    message = 'Something went wrong on our side. Please try again';
    details = undefined;
  }

  res.status(status).json({ error: message, ...(code && { code }), ...(details && { details }) });
}
