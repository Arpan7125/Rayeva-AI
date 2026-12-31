const { AppError } = require('./errors');

/** Express 4 does not catch rejected promises, so every async route goes through this. */
const route = (handler) => (req, res, next) => {
  Promise.resolve(handler(req, res)).catch(next);
};

/** Parse with a zod schema or answer 400 with the fields that are wrong. */
function parse(schema, input) {
  const result = schema.safeParse(input);
  if (result.success) return result.data;
  throw new AppError(400, 'Validation failed', result.error.issues.map((issue) => ({
    field: issue.path.join('.'),
    message: issue.message,
  })));
}

module.exports = { route, parse };
