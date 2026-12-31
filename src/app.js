const path = require('node:path');
const express = require('express');
const helmet = require('helmet');
const { rateLimit, ipKeyGenerator } = require('express-rate-limit');

const logger = require('./config/logger');
const { AppError } = require('./lib/errors');

/**
 * @param {object} options
 * @param {object} options.ai            from createAI()
 * @param {object} [options.db]          one shared database
 * @param {object} [options.visitors]    or one private database per visitor (demo)
 */
function createApp({ ai, db, visitors, trustProxyHops = 0, requestsPerMinute = 60 }) {
  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', trustProxyHops);
  app.use(helmet({ contentSecurityPolicy: { directives: { 'upgrade-insecure-requests': null } } }));

  app.get('/health', (_req, res) => {
    res.json({ status: 'ok', demo: Boolean(visitors), ai: ai.live ? 'claude' : 'sample' });
  });
  app.use(express.static(path.join(__dirname, '..', 'public')));

  app.use('/api', rateLimit({
    windowMs: 60 * 1000,
    limit: requestsPerMinute,
    standardHeaders: 'draft-7',
    legacyHeaders: false,
    message: { success: false, error: 'Too many requests. Wait a minute and try again.' },
  }));
  app.use('/api', express.json({ limit: '10kb' }));
  app.use('/api', (req, _res, next) => {
    if (!visitors) {
      req.ctx = { ai, db };
      return next();
    }
    const id = req.get('x-visitor-id');
    if (!visitors.isValidId(id)) return next(new AppError(400, 'The X-Visitor-Id header must be a random UUID (version 4).'));
    req.ctx = { ai, db: visitors.get(id, ipKeyGenerator(req.ip)) };
    return next();
  });

  app.use('/api/catalog', require('./modules/catalog/catalogRoutes'));
  app.use('/api/proposals', require('./modules/proposal/proposalRoutes'));
  app.use('/api/impact', require('./modules/impact/impactRoutes'));
  app.use('/api/support', require('./modules/support/supportRoutes'));

  app.use((_req, _res, next) => next(new AppError(404, 'Not found')));

  app.use((error, req, res, _next) => {
    // body-parser marks its own errors (bad JSON, too large) as safe with `expose`.
    // Express throws a URIError for a broken address such as /api/proposals/%zz.
    if (error instanceof URIError) error = new AppError(400, 'The address is not valid.');
    const known = error instanceof AppError || (error.expose && error.status < 500);
    if (!known) logger.error('Unhandled error', { path: req.path, error: error.message });
    res.status(known ? error.status : 500).json({
      success: false,
      error: known ? error.message : 'Something went wrong on the server.',
      ...(known && error.details && { details: error.details }),
    });
  });
  return app;
}

module.exports = { createApp };
