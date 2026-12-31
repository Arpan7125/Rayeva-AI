const { PrismaClient } = require('@prisma/client');

const createDb = () => new PrismaClient();

module.exports = { createDb };
