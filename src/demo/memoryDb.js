/**
 * The few Prisma calls this app makes, kept in memory. Used by the public demo
 * and the tests. Each collection keeps only its newest MAX_ROWS rows.
 */
const { randomUUID } = require('node:crypto');
const { SAMPLE_ORDERS } = require('../data/sampleOrders');

const MAX_ROWS = 20;

const matches = (row, where = {}) => Object.entries(where).every(([key, wanted]) => (
  wanted && typeof wanted === 'object' ? row[key].includes(wanted.has) : row[key] === wanted
));

function collection(initial = []) {
  let rows = [];
  let sequence = 0;

  const sorted = (where, orderBy) => {
    const found = rows.filter((row) => matches(row, where));
    if (!orderBy) return found;
    const [[key, direction]] = Object.entries(orderBy);
    const sign = direction === 'desc' ? -1 : 1;
    // Rows made in the same millisecond keep the order they were added in.
    const value = (row) => (key === 'createdAt' ? row.sequence : row[key]);
    return found.sort((a, b) => sign * (value(a) < value(b) ? -1 : 1));
  };
  const copy = (row) => {
    if (!row) return null;
    const { sequence: _, ...fields } = structuredClone(row);
    return fields;
  };

  const api = {
    async create({ data }) {
      const now = new Date();
      sequence += 1;
      const row = structuredClone({ id: randomUUID(), createdAt: now, updatedAt: now, ...data, sequence });
      rows = [...rows, row].slice(-MAX_ROWS);
      return copy(row);
    },
    async findMany({ where, orderBy, skip = 0, take = MAX_ROWS } = {}) {
      return sorted(where, orderBy).slice(skip, skip + take).map(copy);
    },
    async findFirst({ where, orderBy } = {}) { return copy(sorted(where, orderBy)[0]); },
    async findUnique({ where }) { return copy(sorted(where)[0]); },
    async count({ where } = {}) { return sorted(where).length; },
    async update({ where, data }) {
      const [row] = sorted(where);
      if (!row) throw new Error('Row not found');
      Object.assign(row, structuredClone(data), { updatedAt: new Date() });
      return copy(row);
    },
  };
  initial.forEach((data) => api.create({ data }));
  return api;
}

const createMemoryDb = () => ({
  product: collection(),
  proposal: collection(),
  order: collection(SAMPLE_ORDERS),
  aiLog: collection(),
  whatsAppConversation: collection(),
});

module.exports = { createMemoryDb, MAX_ROWS };
