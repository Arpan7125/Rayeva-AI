/**
 * src/index.js
 * Rayeva AI Modules - Express server entry point
 */

require('dotenv').config();

const express     = require('express');
const path        = require('path');
const helmet      = require('helmet');
const cors        = require('cors');
const rateLimit   = require('express-rate-limit');

const logger         = require('./config/logger');
const { disconnectDB } = require('./config/db');

// ── Route imports ──────────────────────────────────────────
const catalogRoutes   = require('./modules/catalog/catalogRoutes');
const proposalRoutes  = require('./modules/proposal/proposalRoutes');

// ── App setup ──────────────────────────────────────────────
const app = express();

app.use(helmet({ contentSecurityPolicy: false }));
app.use(cors());
app.use(express.json({ limit: '1mb' }));
app.use(express.urlencoded({ extended: true }));

// Rate limiting
app.use(rateLimit({
  windowMs: parseInt(process.env.RATE_LIMIT_WINDOW_MS) || 15 * 60 * 1000,
  max:      parseInt(process.env.RATE_LIMIT_MAX_REQUESTS) || 100,
  message:  { success: false, error: 'Too many requests, please try again later.' },
}));

// ── Health check ───────────────────────────────────────────
app.get('/health', (_req, res) => {
  res.json({
    status: 'ok',
    version: '1.0.0',
    timestamp: new Date().toISOString(),
    modules: ['catalog', 'proposal', 'impact (outlined)', 'whatsapp (outlined)'],
  });
});

// ── Static frontend ────────────────────────────────────────
app.use(express.static(path.join(__dirname, '..', 'public')));

// ── Routes ─────────────────────────────────────────────────
app.use('/api/catalog',   catalogRoutes);
app.use('/api/proposals', proposalRoutes);

// ── Global error handler ───────────────────────────────────
app.use((err, req, res, _next) => {
  logger.error('[Server] Unhandled error', { path: req.path, error: err.message });
  res.status(500).json({ success: false, error: 'Internal server error' });
});

// ── 404 handler ────────────────────────────────────────────
app.use((req, res) => {
  res.status(404).json({ success: false, error: `Route ${req.path} not found` });
});

// ── Start ──────────────────────────────────────────────────
const PORT = process.env.PORT || 3000;
const server = app.listen(PORT, () => {
  logger.info(`Rayeva AI Modules running on port ${PORT} [${process.env.NODE_ENV}]`);
});

// Graceful shutdown
async function shutdown() {
  logger.info('Shutting down gracefully...');
  server.close(async () => {
    await disconnectDB();
    process.exit(0);
  });
}

process.on('SIGTERM', shutdown);
process.on('SIGINT',  shutdown);

module.exports = app; // for tests
