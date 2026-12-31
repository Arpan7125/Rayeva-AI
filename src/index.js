require('dotenv').config({ quiet: true });
const Anthropic = require('@anthropic-ai/sdk');

const { createApp } = require('./app');
const { createAI } = require('./config/ai');
const { readEnv } = require('./config/env');
const logger = require('./config/logger');

const settings = readEnv();
const ai = createAI({
  client: settings.useClaude ? new Anthropic() : null,
  model: settings.model,
});

const db = settings.demo ? null : require('./config/db').createDb();
const visitors = settings.demo ? require('./demo/visitors').createVisitors() : undefined;
// Also forget idle visitors when nobody is asking for anything.
if (visitors) setInterval(() => visitors.dropIdle(), 60_000).unref();

const app = createApp({ ai, db, visitors, trustProxyHops: settings.trustProxyHops, requestsPerMinute: settings.requestsPerMinute });
const server = app.listen(settings.port, settings.host, (error) => {
  if (error) throw error;
  logger.info('Server started', { port: server.address().port, demo: settings.demo, answers: ai.live ? 'claude' : 'sample rules' });
});

function stop() {
  server.close(async () => {
    await db?.$disconnect();
    process.exit(0);
  });
  server.closeIdleConnections();
}
process.on('SIGTERM', stop);
process.on('SIGINT', stop);
