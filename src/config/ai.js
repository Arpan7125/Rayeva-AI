/**
 * src/config/ai.js
 * Centralised AI client (OpenAI).
 * All AI calls go through callAI() — never instantiate OpenAI directly elsewhere.
 */

const OpenAI = require('openai');
const { v4: uuidv4 } = require('uuid');
const logger = require('./logger');

const AI_MOCK_MODE = process.env.AI_MOCK_MODE === 'true';

let openai = null;

if (!AI_MOCK_MODE) {
  if (!process.env.OPENAI_API_KEY) {
    throw new Error('OPENAI_API_KEY is not set and AI_MOCK_MODE is not enabled. Check your .env file.');
  }

  openai = new OpenAI({
    apiKey: process.env.OPENAI_API_KEY,
  });
} else {
  logger.warn('[AI] Running in MOCK mode — no real API calls will be made.');
}

const AI_MODEL   = process.env.AI_MODEL        || 'gpt-4o-mini';
const MAX_TOKENS = parseInt(process.env.AI_MAX_TOKENS) || 2048;

/**
 * Core AI call wrapper.
 * @param {object} opts
 * @param {string}  opts.module     - which module is calling ("catalog" | "proposal" | "impact" | "whatsapp")
 * @param {string}  opts.systemPrompt
 * @param {string}  opts.userPrompt
 * @param {object}  [opts.db]       - prisma instance for logging
 * @param {object}  [opts.logMeta]  - extra fields for AiLog (productId, proposalId, orderId)
 * @returns {{ parsed: any, rawText: string, logId: string }}
 */
async function callAI({ module: mod, systemPrompt, userPrompt, db, logMeta = {} }) {
  const callId   = uuidv4();
  const start    = Date.now();

  logger.info(`[AI:${mod}] call started`, { callId });

  let rawText    = '';
  let success    = true;
  let errorMsg   = null;
  let parsed     = null;
  let usage      = {};

  try {
    if (AI_MOCK_MODE) {
      // Deterministic mock payloads for demo when real API is unavailable
      const mock = buildMockResponse(mod, { systemPrompt, userPrompt });
      rawText = JSON.stringify(mock);
      parsed  = mock;
      usage   = { prompt_tokens: 0, completion_tokens: 0 };

      logger.info(`[AI:${mod}] mock call success`, {
        callId,
        latencyMs: Date.now() - start,
      });
    } else {
      const response = await openai.chat.completions.create({
        model:      AI_MODEL,
        max_tokens: MAX_TOKENS,
        messages: [
          { role: 'system', content: systemPrompt },
          { role: 'user',   content: userPrompt },
        ],
      });

      rawText = response.choices[0]?.message?.content ?? '';
      usage   = response.usage ?? {};

      // Always attempt JSON extraction — prompts must instruct the model to return JSON
      parsed = extractJSON(rawText);

      logger.info(`[AI:${mod}] call success`, {
        callId,
        latencyMs: Date.now() - start,
        inputTokens: usage.prompt_tokens,
        outputTokens: usage.completion_tokens,
      });
    }
  } catch (err) {
    success  = false;
    errorMsg = err.message;
    logger.error(`[AI:${mod}] call failed`, { callId, error: err.message });

    // If OpenAI returns a 429 (quota exceeded), surface a clearer error
    if (err.status === 429 || err.code === 'insufficient_quota') {
      throw new Error('AI provider quota exceeded (HTTP 429). Enable AI_MOCK_MODE=true in .env to use deterministic mock data for the demo, or update your OpenAI plan.');
    }

    throw err;
  } finally {
    // Persist log if db provided
    if (db) {
      try {
        await db.aiLog.create({
          data: {
            module:       mod,
            prompt:       `SYSTEM:\n${systemPrompt}\n\nUSER:\n${userPrompt}`,
            response:     rawText,
            parsedOutput: parsed,
            promptTokens: usage.prompt_tokens     ?? null,
            outputTokens: usage.completion_tokens  ?? null,
            latencyMs:    Date.now() - start,
            success,
            errorMessage: errorMsg,
            ...logMeta,
          },
        });
      } catch (dbErr) {
        logger.warn('[AI] Failed to persist AI log', { error: dbErr.message });
      }
    }
  }

  return { parsed, rawText, callId };
}

/**
 * Extract JSON from model output.
 * Handles both raw JSON and markdown-fenced ```json blocks.
 */
function extractJSON(text) {
  // Try direct parse first
  try { return JSON.parse(text.trim()); } catch (_) {}

  // Try extracting from ```json ... ``` fence
  const fence = text.match(/```(?:json)?\s*([\s\S]*?)```/);
  if (fence) {
    try { return JSON.parse(fence[1].trim()); } catch (_) {}
  }

  // Try first { ... } block
  const braceMatch = text.match(/\{[\s\S]*\}/);
  if (braceMatch) {
    try { return JSON.parse(braceMatch[0]); } catch (_) {}
  }

  return null; // could not parse
}

// Simple deterministic mocks for demo mode
function buildMockResponse(mod, { systemPrompt, userPrompt }) {
  if (mod === 'catalog') {
    return {
      primaryCategory: 'Kitchen & Dining',
      subCategory: 'Reusable Cutlery Sets',
      seoTags: [
        'bamboo-cutlery-set',
        'reusable-travel-cutlery',
        'eco-friendly-utensils',
        'zero-waste-cutlery',
        'plastic-free-travel-set',
      ],
      sustainabilityFilters: ['plastic-free', 'recycled-material'],
      confidence: 0.92,
      reasoning: 'Bamboo reusable utensils designed for on-the-go dining fit the sustainable Kitchen & Dining category.',
    };
  }

  if (mod === 'proposal') {
    return {
      proposalTitle: 'Sustainable Office Essentials Proposal',
      executiveSummary: 'This proposal equips GreenTech Solutions with plastic-free, reusable office essentials within the stated budget.',
      productMix: [
        {
          productName: 'Bamboo Cutlery Travel Set',
          category: 'Kitchen & Dining',
          quantity: 50,
          unitCost: 450,
          totalCost: 22500,
          sustainabilityFilters: ['plastic-free', 'zero-waste'],
          justification: 'Provides each employee with a reusable alternative to single-use plastic cutlery.',
        },
        {
          productName: 'Recycled Paper Notebooks',
          category: 'Office & Stationery',
          quantity: 100,
          unitCost: 120,
          totalCost: 12000,
          sustainabilityFilters: ['recycled-material'],
          justification: 'Switches core stationery to recycled paper with minimal behaviour change.',
        },
      ],
      budgetAllocation: {
        'Kitchen & Dining': 22500,
        'Office & Stationery': 12000,
      },
      costBreakdown: {
        subtotal: 34500,
        discount: 3450,
        discountReason: 'B2B volume discount (10%)',
        shipping: 1400,
        total: 32450,
      },
      impactPositioning: 'By transitioning everyday office consumables to reusable and recycled alternatives, GreenTech Solutions reduces plastic waste and paper footprint while signalling a strong sustainability culture to employees and clients.',
      alternativeOptions: [
        {
          name: 'Stainless Steel Lunchboxes',
          reason: 'High impact but deprioritised to stay within initial pilot budget.',
        },
      ],
    };
  }

  // Generic fallback
  return {
    message: 'Mock AI response',
    note: 'Enable real OpenAI credentials and set AI_MOCK_MODE=false for live calls.',
  };
}

module.exports = { callAI, extractJSON };
