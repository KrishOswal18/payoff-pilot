// An error that also carries an HTTP status code.
// Example: throw new ApiError(404, 'Debt not found')
export class ApiError extends Error {
  constructor(status, message, details) {
    super(message);
    this.status = status;
    this.details = details;
  }
}
