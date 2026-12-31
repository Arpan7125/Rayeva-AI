const http = require('node:http');
const { randomUUID } = require('node:crypto');
const Anthropic = require('@anthropic-ai/sdk');

const { createApp } = require('../src/app');
const { createAI } = require('../src/config/ai');
const { createMemoryDb } = require('../src/demo/memoryDb');

async function listen(t, handler) {
  const server = http.createServer(handler);
  await new Promise((resolve) => { server.listen(0, '127.0.0.1', resolve); });
  t.after(() => { server.closeAllConnections(); server.close(); });
  return `http://127.0.0.1:${server.address().port}`;
}

/** Start the app. call(path, body, headers) returns { status, body }. */
async function startApp(t, options = {}) {
  const db = options.visitors ? undefined : options.db ?? createMemoryDb();
  const url = await listen(t, createApp({ ai: createAI(), requestsPerMinute: 1000, ...options, db }));
  const call = async (path, body, headers = {}) => {
    const response = await fetch(url + path, {
      method: body === undefined ? 'GET' : 'POST',
      headers: { ...(body !== undefined && { 'Content-Type': 'application/json' }), ...headers },
      body: body === undefined ? undefined : typeof body === 'string' ? body : JSON.stringify(body),
    });
    return { status: response.status, body: await response.json(), headers: response.headers };
  };
  return { url, db, call };
}

/**
 * A stand-in for the Claude API, reached through the real SDK, so the request
 * we send and the way we read the reply are both exercised.
 */
async function fakeClaude(t, reply) {
  const requests = [];
  const url = await listen(t, async (req, res) => {
    let text = '';
    for await (const chunk of req) text += chunk;
    requests.push({ headers: req.headers, body: JSON.parse(text) });
    const { status = 200, answer, raw, stopReason = 'end_turn' } = reply;
    res.writeHead(status, { 'content-type': 'application/json' });
    if (status !== 200) return res.end(JSON.stringify({ type: 'error', error: { type: 'api_error', message: 'secret detail' } }));
    return res.end(JSON.stringify({
      id: 'msg_1', type: 'message', role: 'assistant', model: 'claude-opus-5-6', stop_reason: stopReason, stop_sequence: null,
      content: answer === undefined && raw === undefined ? [] : [{ type: 'text', text: raw ?? JSON.stringify(answer), citations: null }],
      usage: { input_tokens: 11, output_tokens: 7 },
    }));
  });
  const client = new Anthropic({ apiKey: 'test-key', baseURL: url, maxRetries: 0 });
  return { ai: createAI({ client }), requests };
}

const PROPOSAL = { clientName: 'Acme', industry: 'Software', budgetLimit: 75000, employees: 120, requirements: 'office kitchen and welcome kits' };
const PRODUCT = { name: 'Bamboo toothbrush', description: 'A vegan toothbrush with a bamboo handle. Not compostable.' };

module.exports = { startApp, fakeClaude, newVisitor: randomUUID, PROPOSAL, PRODUCT };
