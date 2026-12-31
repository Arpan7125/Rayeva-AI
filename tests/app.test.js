const test = require('node:test');
const assert = require('node:assert/strict');
const { startApp, newVisitor, PROPOSAL, PRODUCT } = require('./helpers');
const { createVisitors, MAX_PER_ADDRESS, MAX_VISITORS, IDLE_MS } = require('../src/demo/visitors');
const { MAX_ROWS } = require('../src/demo/memoryDb');

test('sample drafts go over budget and the stored total does not', async (t) => {
  const { call } = await startApp(t);
  const { body } = await call('/api/proposals/generate', PROPOSAL);
  assert.equal(body.data.source, 'sample');
  assert.equal(body.data.wasOverBudget, true);
  assert.ok(body.data.budgetUsedPercent <= 100);
  const list = await call('/api/proposals');
  assert.equal(list.body.data[0].totalCost, body.data.costBreakdown.total);
  assert.equal((await call(`/api/proposals/${body.data.proposalId}`)).body.data.clientName, 'Acme');
  assert.equal((await call('/api/proposals/unknown')).status, 404);
});

test('the smallest allowed budget still works', async (t) => {
  const { call } = await startApp(t);
  const { status, body } = await call('/api/proposals/generate', { ...PROPOSAL, budgetLimit: 1000 });
  assert.equal(status, 201);
  assert.ok(body.data.costBreakdown.total <= 1000);
});

test('bad input gets a 400 or 413, never a 500', async (t) => {
  const { call } = await startApp(t);
  for (const change of [{ budgetLimit: 999 }, { budgetLimit: '75000' }, { budgetLimit: null }, { budgetLimit: 1127.999999995 }, { clientName: 'a\u0000b' }, { clientName: ' ' }, { employees: 1.5 }, { preferredCategories: ['Cars'] }]) {
    assert.equal((await call('/api/proposals/generate', { ...PROPOSAL, ...change })).status, 400, JSON.stringify(change));
  }
  assert.equal((await call('/api/catalog/classify', { name: 'x', description: 'short' })).status, 400);
  for (const query of ['?page=0', '?page=abc', '?limit=100000', '?category=x', '?filter[has]=vegan']) {
    assert.equal((await call(`/api/catalog/products${query}`)).status, 400, query);
  }
  assert.equal((await call('/api/support/message', '{bad json')).status, 400);
  assert.equal((await call('/api/support/message', JSON.stringify({ message: 'x'.repeat(20000) }))).status, 413);
  assert.equal((await call('/api/nothing')).status, 404);
  assert.equal((await call('/api/proposals/%zz')).status, 400);
});

test('database errors are not shown to the caller', async (t) => {
  const { call, db } = await startApp(t);
  db.proposal.findMany = async () => { throw new Error('password=hunter2'); };
  const { status, body } = await call('/api/proposals');
  assert.equal(status, 500);
  assert.ok(!JSON.stringify(body).includes('hunter2'));
});

test('products can be listed by category and claim', async (t) => {
  const { call } = await startApp(t);
  await call('/api/catalog/classify', PRODUCT);
  assert.equal((await call('/api/catalog/products?filter=vegan')).body.meta.total, 1);
  assert.equal((await call('/api/catalog/products?filter=organic')).body.meta.total, 0);
});

test('support answers from real order data and never shows another customer their order', async (t) => {
  const { call } = await startApp(t);
  const ask = async (phone, message) => (await call('/api/support/message', { phone, message })).body.data;
  const [a, b] = ['+910000000001', '+910000000002'];

  assert.match((await ask(a, 'Where is my order rv-1001?')).reply, /RV-1001 has been shipped. The total is ₹2,000\./);
  const other = await ask(b, 'Where is order RV-1001?');
  assert.ok(!other.reply.includes('shipped'));
  assert.equal(other.reply, (await ask(b, 'Where is order RV-9999?')).reply, 'the reply does not reveal that the order exists');
  assert.match((await ask(a, 'What is your return policy?')).reply, /14 days/);
  for (const message of ['Where is RV 1002?', 'RV1002', 'order 1002', 'Has #1002 shipped?', 'status of rv-1002']) {
    assert.match((await ask(b, message)).reply, /RV-1002/, message);
  }
  assert.match((await ask(b, 'Where is my order?')).reply, /RV-1003/);
  assert.match((await ask(a, 'Where is RV-1234567?')).reply, /could not find/);
  for (const message of ['My lunch box arrived damaged', 'I want my money back', 'My mug arrived cracked', 'It arrived in pieces', 'You sent the wrong size',
    'My order never arrived', 'I want to complain about my order', 'I got a rash from the soap', 'I want to cancel my order',
    'What is your policy? Please give me my money back']) {
    assert.equal((await ask(a, message)).escalated, true, message);
  }
  for (const [message, intent] of [['Is the lunch box unbroken?', 'other'], ['Was the shipment broken into two parcels?', 'order_status'],
    ['Can I return this?', 'return_policy'], ['Do you accept returns?', 'return_policy'], ['When will my package arrive?', 'order_status'],
    ['What is your privacy policy?', 'other'], ['In order to clean it, what do I use?', 'other']]) {
    const result = await ask(a, message);
    assert.deepEqual([result.intent, result.escalated], [intent, false], message);
  }
  assert.equal((await ask(a, 'hello')).intent, 'other');
});

test('demo visitors cannot see each other', async (t) => {
  const { call } = await startApp(t, { visitors: createVisitors() });
  const [one, two] = [newVisitor(), newVisitor()].map((id) => ({ 'X-Visitor-Id': id }));
  const { body } = await call('/api/proposals/generate', PROPOSAL, one);
  assert.equal((await call('/api/proposals', undefined, one)).body.data.length, 1);
  assert.equal((await call('/api/proposals', undefined, two)).body.data.length, 0);
  assert.equal((await call(`/api/proposals/${body.data.proposalId}`, undefined, two)).status, 404);
  assert.equal((await call('/api/proposals')).status, 400);
  assert.equal((await call('/api/proposals', undefined, { 'X-Visitor-Id': '1' })).status, 400);
});

test('demo storage is limited and forgets idle visitors', async () => {
  let time = 0;
  const visitors = createVisitors({ now: () => time });
  const mine = newVisitor();
  const db = visitors.get(mine, 'me');
  for (let i = 0; i < MAX_ROWS + 5; i += 1) await db.product.create({ data: { name: String(i) } });
  assert.equal(await db.product.count(), MAX_ROWS);

  for (let i = 0; i < MAX_PER_ADDRESS + 20; i += 1) visitors.get(newVisitor(), 'crowd');
  assert.equal(visitors.size, 1 + MAX_PER_ADDRESS, 'one address cannot push others out');
  for (let i = 0; i < MAX_VISITORS * 2; i += 1) visitors.get(newVisitor(), `address-${i}`);
  assert.equal(visitors.size, MAX_VISITORS);

  time = IDLE_MS + 1;
  visitors.dropIdle();
  assert.equal(visitors.size, 0);
});

test('requests are limited per address', async (t) => {
  const { call } = await startApp(t, { requestsPerMinute: 3 });
  const statuses = [];
  for (let i = 0; i < 4; i += 1) statuses.push((await call('/api/catalog/meta')).status);
  assert.deepEqual(statuses, [200, 200, 200, 429]);
});

test('the page is served with a policy that blocks injected scripts', async (t) => {
  const { url } = await startApp(t);
  const response = await fetch(url);
  assert.equal(response.status, 200);
  assert.match(response.headers.get('content-security-policy'), /script-src 'self'/);
  assert.ok(!/<script>|onclick=|style=/.test(await response.text()));
});
