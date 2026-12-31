const test = require('node:test');
const assert = require('node:assert/strict');
const { startApp, fakeClaude, PROPOSAL, PRODUCT } = require('./helpers');

const proposal = (items) => ({ title: 'T', summary: 'S', items });

test('a Claude proposal over the limit is stored within it', async (t) => {
  const { ai, requests } = await fakeClaude(t, { answer: proposal([{ productId: 'KD-02', quantity: 5000, reason: 'r' }]) });
  const { call, db } = await startApp(t, { ai });
  const { status, body } = await call('/api/proposals/generate', PROPOSAL);
  assert.equal(status, 201);
  assert.equal(body.data.source, 'claude');
  assert.ok(body.data.costBreakdown.total <= PROPOSAL.budgetLimit);

  const [stored] = await db.proposal.findMany();
  assert.equal(stored.totalCost, body.data.costBreakdown.total);
  const [log] = await db.aiLog.findMany();
  assert.deepEqual([log.module, log.model, log.success, log.promptTokens, log.outputTokens], ['proposal', 'claude-opus-5-6', true, 11, 7]);

  const { body: sent, headers } = requests[0];
  assert.equal(sent.model, 'claude-opus-5-6');
  assert.equal(sent.output_config.format.type, 'json_schema');
  assert.equal(sent.output_config.effort, 'medium');
  assert.equal(sent.fallbacks, 'default');
  assert.match(headers['anthropic-beta'], /server-side-fallback-2026-07-01/);
  assert.equal(sent.temperature, undefined);
  assert.ok(sent.messages[0].content.includes('Budget limit in INR: 75000'));
});

for (const [name, reply, status, says] of [
  ['declined', { raw: '{"title":"T', stopReason: 'refusal' }, 502, /declined/],
  ['cut short', { raw: '{"title":"T', stopReason: 'max_tokens' }, 502, /cut off/],
  ['the wrong shape', { raw: '{"a":1}', stopReason: 'schema_enforcement_failed' }, 502, /expected shape/],
  ['a product that does not exist', { answer: proposal([{ productId: 'FAKE', quantity: 1, reason: 'r' }]) }, 502, /expected shape/],
  ['a rate limit', { status: 429 }, 503],
  ['a bad key', { status: 401 }, 503],
  ['a server error', { status: 500 }, 502],
]) {
  test(`an answer that is ${name} is refused, logged and not stored`, async (t) => {
    const { ai } = await fakeClaude(t, reply);
    const { call, db } = await startApp(t, { ai });
    const response = await call('/api/proposals/generate', PROPOSAL);
    assert.equal(response.status, status);
    assert.ok(!JSON.stringify(response.body).includes('secret detail'));
    assert.equal(await db.proposal.count(), 0);
    const [log] = await db.aiLog.findMany();
    assert.equal(log.success, false);
    assert.ok(log.errorMessage);
    if (reply.status === undefined) {
      assert.equal(log.promptTokens, 11, 'a refused answer still cost tokens');
      assert.match(response.body.error, says);
    }
  });
}

test('a made-up eco claim from Claude never reaches the product', async (t) => {
  const { ai } = await fakeClaude(t, { answer: {
    primaryCategory: 'Personal Care & Beauty', subCategory: 'Toothbrushes', seoTags: ['a', 'b', 'c', 'd', 'e'], confidence: 0.9, reasoning: 'r',
    claims: [{ filter: 'compostable', quote: 'fully compostable' }, { filter: 'vegan', quote: 'vegan' }],
  } });
  const { call, db } = await startApp(t, { ai });
  assert.equal((await call('/api/catalog/classify', PRODUCT)).status, 201);
  assert.deepEqual((await db.product.findMany())[0].sustainabilityFilters, ['vegan']);
});

test('impact text with an invented comparison is replaced by our own', async (t) => {
  const { ai } = await fakeClaude(t, { answer: { statement: 'You saved 99 trees!' } });
  const { call } = await startApp(t, { ai });
  const { body } = await call('/api/impact/RV-1001', {});
  assert.equal(body.data.source, 'template');
  assert.ok(!body.data.statement.includes('99'));
});

test('impact text keeps its words and gets our figures', async (t) => {
  const { ai } = await fakeClaude(t, { answer: { statement: 'By our estimate, {items} avoided {plastic} and {carbon}. {local} came from nearby.' } });
  const { call } = await startApp(t, { ai });
  const { body } = await call('/api/impact/RV-1001', {});
  assert.equal(body.data.source, 'claude');
  assert.match(body.data.statement, /^By our estimate, 4 items avoided \d+ g of plastic/);
});

test('prices and savings written by Claude are left out of the summary', async (t) => {
  const { ai } = await fakeClaude(t, { answer: { title: ' ', summary: 'Total is ₹12 and saves 900 kg CO2', items: [{ productId: 'OS-01', quantity: 5, reason: 'r' }] } });
  const { call } = await startApp(t, { ai });
  const { body } = await call('/api/proposals/generate', PROPOSAL);
  assert.equal(body.data.title, 'Proposal for Acme');
  assert.equal(body.data.summary, 'A product mix for Acme.');
});

test('a complaint reaches a person even when Claude is down', async (t) => {
  const { ai, requests } = await fakeClaude(t, { status: 500 });
  const { call, db } = await startApp(t, { ai });
  const { body } = await call('/api/support/message', { phone: '+910000000001', message: 'My lunch box arrived broken' });
  assert.equal(body.data.escalated, true);
  assert.equal(requests.length, 0);
  assert.equal((await db.whatsAppConversation.findMany()).filter((row) => row.escalated).length, 1);
});
