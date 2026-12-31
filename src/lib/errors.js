/** Errors whose message is safe to show to the caller. */
class AppError extends Error {
  constructor(status, message, details) {
    super(message);
    this.status = status;
    this.details = details;
  }
}

/** The model answered, but the answer broke a rule and was not stored. */
class UnusableAnswerError extends AppError {
  constructor(reason) {
    super(502, `The AI answer was rejected: ${reason}`);
  }
}

module.exports = { AppError, UnusableAnswerError };
