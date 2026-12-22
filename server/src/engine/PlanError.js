// Thrown when a plan cannot be built from the given numbers, e.g. the budget is
// below the minimum payments. `code` is stable for the UI and tests; `message` is for people.
// The API layer turns this into a 422 response.
export class PlanError extends Error {
  constructor(code, message, details) {
    super(message);
    this.name = 'PlanError';
    this.code = code;
    this.details = details;
  }
}
