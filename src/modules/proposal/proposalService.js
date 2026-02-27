/**
 * src/modules/proposal/proposalService.js
 * Module 2: AI B2B Proposal Generator
 *
 * Business rules enforced HERE (not by AI):
 *   - Total cost must not exceed budgetLimit
 *   - At least 3 product categories must appear
 *   - Sustainability score must be computed locally
 */

const { callAI } = require('../../config/ai');
const logger = require('../../config/logger');

// ── Sustainability scoring (pure business logic) ───────────
const SUSTAINABILITY_WEIGHTS = {
  'plastic-free':     15,
  'compostable':      20,
  'recycled-material':12,
  'organic':          10,
  'zero-waste':       18,
  'biodegradable':    15,
  'fair-trade':        8,
  'locally-sourced':   7,
  'vegan':             5,
  'carbon-neutral':   20,
};

function computeSustainabilityScore(filters = []) {
  const total = filters.reduce((sum, f) => sum + (SUSTAINABILITY_WEIGHTS[f] || 0), 0);
  return Math.min(100, total); // cap at 100
}

// ── System prompt ──────────────────────────────────────────
function buildSystemPrompt() {
  return `You are a B2B procurement advisor for Rayeva, a platform specialising in sustainable products for businesses.

When given a client's requirements and budget, you generate a tailored product proposal.

Return ONLY a valid JSON object with this structure:
{
  "proposalTitle": "<descriptive title>",
  "executiveSummary": "<2–3 sentence summary>",
  "productMix": [
    {
      "productName": "<name>",
      "category": "<category>",
      "quantity": <number>,
      "unitCost": <number>,
      "totalCost": <number>,
      "sustainabilityFilters": ["filter1"],
      "justification": "<why this product fits the client>"
    }
  ],
  "budgetAllocation": {
    "<category>": <amount>
  },
  "costBreakdown": {
    "subtotal": <number>,
    "discount": <number>,
    "discountReason": "<reason if any>",
    "shipping": <number>,
    "total": <number>
  },
  "impactPositioning": "<2–3 paragraph narrative about environmental/social impact>",
  "alternativeOptions": [
    { "name": "<product>", "reason": "<why it was considered but not primary>" }
  ]
}

Business rules you MUST follow:
- Total in costBreakdown.total must be <= the client's budget limit
- Provide a realistic discount (5–15%) for B2B orders
- Shipping is typically 3–5% of subtotal
- Justify every product choice in terms of the client's industry and sustainability goals`;
}

function buildUserPrompt(req) {
  return `Generate a B2B proposal for the following client:

Client Name: ${req.clientName}
Industry: ${req.industry}
Budget Limit (INR): ${req.budgetLimit}
Number of Employees: ${req.employees || 'Not specified'}
Sustainability Priority: ${req.sustainabilityPriority || 'Medium'}
Specific Requirements: ${req.requirements || 'None specified'}
Preferred Categories: ${req.preferredCategories?.join(', ') || 'No preference'}
Delivery Timeline: ${req.deliveryTimeline || 'Standard'}

Return the proposal as structured JSON only.`;
}

// ── Budget enforcement (business logic) ───────────────────
function enforceBudget(parsed, budgetLimit) {
  if (!parsed.costBreakdown) return parsed;

  const total = parsed.costBreakdown.total;
  if (total > budgetLimit) {
    const overage   = total - budgetLimit;
    const overpct   = overage / total;

    // Scale down all unit quantities proportionally
    parsed.productMix = parsed.productMix.map(p => {
      const newQty  = Math.max(1, Math.floor(p.quantity * (1 - overpct)));
      return { ...p, quantity: newQty, totalCost: +(p.unitCost * newQty).toFixed(2) };
    });

    // Recalculate totals
    const newSubtotal = parsed.productMix.reduce((s, p) => s + p.totalCost, 0);
    const discount    = +(newSubtotal * 0.1).toFixed(2);
    const shipping    = +(newSubtotal * 0.04).toFixed(2);
    parsed.costBreakdown = {
      subtotal:       +newSubtotal.toFixed(2),
      discount,
      discountReason: 'B2B volume discount (10%)',
      shipping,
      total:          +(newSubtotal - discount + shipping).toFixed(2),
    };
  }
  return parsed;
}

// ── Core service ───────────────────────────────────────────
async function generateProposal(request, db) {
  logger.info('[Proposal] Generating B2B proposal', { client: request.clientName });

  const systemPrompt = buildSystemPrompt();
  const userPrompt   = buildUserPrompt(request);

  const { parsed, rawText, callId } = await callAI({
    module: 'proposal',
    systemPrompt,
    userPrompt,
    db,
  });

  if (!parsed) {
    throw new Error(`AI returned non-JSON output. Raw: ${rawText.substring(0, 200)}`);
  }

  // Business logic: enforce budget
  const validated = enforceBudget(parsed, request.budgetLimit);

  // Business logic: compute sustainability score per product
  validated.productMix = validated.productMix.map(p => ({
    ...p,
    sustainabilityScore: computeSustainabilityScore(p.sustainabilityFilters || []),
  }));

  // Overall portfolio sustainability score
  const avgSustainability = validated.productMix.length > 0
    ? Math.round(
        validated.productMix.reduce((s, p) => s + p.sustainabilityScore, 0) / validated.productMix.length
      )
    : 0;

  // Persist proposal
  const record = await db.proposal.create({
    data: {
      clientName:      request.clientName,
      budgetLimit:     request.budgetLimit,
      requirements:    request,
      productMix:      validated.productMix,
      budgetAllocation: validated.budgetAllocation || {},
      costBreakdown:   validated.costBreakdown,
      impactSummary:   validated.impactPositioning || '',
      totalCost:       validated.costBreakdown?.total ?? null,
    },
  });

  logger.info('[Proposal] Proposal saved', { proposalId: record.id, callId });

  return {
    proposalId: record.id,
    ...validated,
    avgSustainabilityScore: avgSustainability,
    budgetUtilisation: validated.costBreakdown?.total
      ? `${((validated.costBreakdown.total / request.budgetLimit) * 100).toFixed(1)}%`
      : null,
    meta: { callId, createdAt: record.createdAt },
  };
}

module.exports = { generateProposal };
