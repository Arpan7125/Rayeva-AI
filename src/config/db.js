/**
 * src/config/db.js
 * Prisma client singleton — avoids connection pool exhaustion in development
 */
const { PrismaClient } = require('@prisma/client');
const logger = require('./logger');

let prisma;

function getPrisma() {
  if (!prisma) {
    prisma = new PrismaClient({
      log: [
        { emit: 'event', level: 'query' },
        { emit: 'event', level: 'error' },
      ],
    });
    if (process.env.NODE_ENV === 'development') {
      prisma.$on('query', e => logger.debug('[DB]', { query: e.query, duration: e.duration }));
    }
    prisma.$on('error', e => logger.error('[DB] Error', { message: e.message }));
  }
  return prisma;
}

async function disconnectDB() {
  if (prisma) await prisma.$disconnect();
}

module.exports = { getPrisma, disconnectDB };
