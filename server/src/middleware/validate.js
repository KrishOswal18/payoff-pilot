import { ApiError } from '../utils/ApiError.js';

// Checks part of the request (body by default) against a zod schema before the controller runs.
// - Valid: the checked part is replaced by the cleaned data (trimmed text, defaults filled in,
//   unknown fields removed).
// - Invalid: reply 400 with one message per wrong field.
// True when the request carries a body, whether or not anything could read it
const hasBody = (req) =>
  req.headers['transfer-encoding'] !== undefined || Number(req.headers['content-length']) > 0;

export const validate =
  (schema, source = 'body') =>
  (req, _res, next) => {
    // express.json() leaves req.body undefined when the Content-Type is not JSON. Without
    // this check every field would be reported as missing, which hides the real mistake.
    if (source === 'body' && req.body === undefined && hasBody(req)) {
      throw new ApiError(415, 'Send the request body as JSON (Content-Type: application/json)');
    }

    const result = schema.safeParse(req[source] ?? {});

    if (!result.success) {
      const details = result.error.issues.map((issue) => ({
        field: issue.path.join('.') || source,
        message: issue.message,
      }));
      throw new ApiError(400, 'Please check the highlighted fields', details);
    }

    // req.query is a getter in Express 5, so cleaned params and query go on req.valid
    if (source === 'body') req.body = result.data;
    else req.valid = { ...req.valid, [source]: result.data };
    next();
  };
