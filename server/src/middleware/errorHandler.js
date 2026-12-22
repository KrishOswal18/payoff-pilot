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
  // Anything can be thrown (even null), and a library may put a bad value in .status
  const safe = err ?? {};
  let status = Number.isInteger(safe.status) && safe.status >= 400 && safe.status < 600 ? safe.status : 500;
  let message = safe.message;
  let details = safe.details;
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
  } else if (err instanceof mongoose.Error.DocumentNotFoundError) {
    // Saving a document that another request deleted in the meantime
    status = 404;
    message = 'This was deleted in the meantime. Refresh and try again';
  } else if (safe.type === 'entity.parse.failed') {
    message = 'Request body is not valid JSON';
  } else if (safe.type === 'entity.too.large') {
    message = 'Request body is too large';
  } else if (safe.type === 'encoding.unsupported') {
    message = 'Request body uses an unsupported Content-Encoding. Send it uncompressed';
  } else if (safe.type === 'charset.unsupported') {
    message = 'Request body must be UTF-8';
  } else if (status === 400 && /^Failed to decode param/.test(message)) {
    // Express could not read a %-escape in the URL, e.g. /api/debts/%E0%A4%A
    message = 'The address contains invalid characters';
  } else if (safe.code === 11000) {
    // A unique index stopped a duplicate (two requests racing past our own check)
    status = 409;
    message = safe.keyPattern?.email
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
