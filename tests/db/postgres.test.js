/** The same flows against a real PostgreSQL. Run with DATABASE_URL set, after db:deploy and db:seed. */
const test = require('node:test');
const assert = require('node:assert/strict');
const { startApp, PROPOSAL, PRODUCT } = require('../helpers');
const { createDb } = require('../../src/config/db');

test('every tool works on PostgreSQL', async (t) => {
  const db = createDb();
  t.after(() => db.$disconnect());
  const { call } = await startApp(t, { db });

  const proposal = await call('/api/proposals/generate', PROPOSAL);
  assert.equal(proposal.status, 201);
  const stored = (await call(`/api/proposals/${proposal.body.data.proposalId}`)).body.data;
  assert.ok(stored.totalCost <= stored.budgetLimit);
  assert.equal(stored.productMix.length, proposal.body.data.items.length);

  assert.equal((await call('/api/catalog/classify', PRODUCT)).status, 201);
  assert.ok((await call('/api/catalog/products?filter=vegan')).body.meta.total >= 1);

  assert.equal((await call('/api/impact/RV-1001', {})).status, 200);
  assert.ok((await db.order.findUnique({ where: { orderNumber: 'RV-1001' } })).impactStatement);

  const support = await call('/api/support/message', { phone: '+910000000002', message: 'Where is RV-1001?' });
  assert.match(support.body.data.reply, /could not find/);

  const log = await db.aiLog.findFirst({ where: { module: 'impact' }, orderBy: { createdAt: 'desc' } });
  assert.equal(log.model, 'sample-rules');
  assert.ok(log.orderId);
});
