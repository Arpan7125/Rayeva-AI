/**
 * src/modules/catalog/catalogService.js
 * Module 1: AI Auto-Category & Tag Generator
 *
 * Business logic is SEPARATE from AI calls.
 * AI generates raw output → business logic validates + enriches → stored to DB.
 */

const { callAI } = require('../../config/ai');
const { validateCatalogOutput } = require('./catalogValidator');
const logger = require('../../config/logger');

// ── Predefined taxonomy (business logic, not AI) ──────────
const CATEGORIES = [
  'Kitchen & Dining',
  'Personal Care & Beauty',
  'Home & Living',
  'Office & Stationery',
  'Food & Beverages',
  'Apparel & Accessories',
  'Baby & Kids',
  'Garden & Outdoor',
  'Cleaning & Hygiene',
  'Wellness & Health',
];

const SUSTAINABILITY_FILTERS = [
  'plastic-free',
  'compostable',
  'vegan',
  'recycled-material',
  'organic',
  'zero-waste',
  'fair-trade',
  'biodegradable',
  'upcycled',
  'carbon-neutral',
  'cruelty-free',
  'locally-sourced',
];

// ── System prompt (kept here for auditability) ─────────────
function buildSystemPrompt() {
  return `You are a product classification AI for Rayeva, a sustainable commerce platform.
Your job is to analyse product information and return ONLY a valid JSON object — no markdown, no explanations.

Available primary categories:
${CATEGORIES.map((c, i) => `${i + 1}. ${c}`).join('\n')}

Available sustainability filters:
${SUSTAINABILITY_FILTERS.join(', ')}

Return this exact JSON structure:
{
  "primaryCategory": "<one of the categories above>",
  "subCategory": "<specific sub-category string>",
  "seoTags": ["tag1", "tag2", ..., "tag10"],
  "sustainabilityFilters": ["filter1", "filter2"],
  "confidence": 0.95,
  "reasoning": "<1–2 sentence explanation of classification>"
}

Rules:
- seoTags: 5–10 tags, lowercase, hyphenated, relevant for SEO (include product type, material, use-case, eco attributes)
- sustainabilityFilters: only use filters from the provided list
- confidence: float 0–1, your certainty in the primary category
- primaryCategory: must exactly match one from the provided list`;
}

function buildUserPrompt(product) {
  return `Classify this product:

Name: ${product.name}
Description: ${product.description}
${product.materials ? `Materials: ${product.materials}` : ''}
${product.brand ? `Brand: ${product.brand}` : ''}
${product.additionalInfo ? `Additional Info: ${product.additionalInfo}` : ''}

Return structured JSON only.`;
}

// ── Core service function ──────────────────────────────────
/**
 * Classify a product and store results.
 * @param {object} product - { name, description, materials?, brand?, additionalInfo? }
 * @param {object} db      - Prisma client
 * @returns {object}       - Full product record with AI classification
 */
async function classifyProduct(product, db) {
  logger.info('[Catalog] Starting classification', { productName: product.name });

  // 1. Call AI
  const systemPrompt = buildSystemPrompt();
  const userPrompt   = buildUserPrompt(product);

  const { parsed, rawText, callId } = await callAI({
    module: 'catalog',
    systemPrompt,
    userPrompt,
    db,
    // logMeta.productId set after creation below
  });

  if (!parsed) {
    throw new Error(`AI returned non-JSON output. Raw: ${rawText.substring(0, 200)}`);
  }

  // 2. Business logic validation (not AI's responsibility)
  const validated = validateCatalogOutput(parsed, {
    allowedCategories: CATEGORIES,
    allowedFilters:    SUSTAINABILITY_FILTERS,
    minTags: 5,
    maxTags: 10,
  });

  // 3. Persist to database
  const record = await db.product.create({
    data: {
      name:                 product.name,
      description:          product.description,
      rawInput:             product,
      primaryCategory:      validated.primaryCategory,
      subCategory:          validated.subCategory,
      seoTags:              validated.seoTags,
      sustainabilityFilters: validated.sustainabilityFilters,
      categoryConfidence:   validated.confidence,
    },
  });

  logger.info('[Catalog] Classification saved', { productId: record.id, callId });

  return {
    productId:            record.id,
    primaryCategory:      validated.primaryCategory,
    subCategory:          validated.subCategory,
    seoTags:              validated.seoTags,
    sustainabilityFilters: validated.sustainabilityFilters,
    confidence:           validated.confidence,
    reasoning:            validated.reasoning,
    meta: {
      callId,
      createdAt: record.createdAt,
    },
  };
}

module.exports = { classifyProduct, CATEGORIES, SUSTAINABILITY_FILTERS };
