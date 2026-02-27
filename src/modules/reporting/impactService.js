/**
 * src/modules/reporting/impactService.js
 * Module 3: AI Impact Reporting Generator
 *
 * ARCHITECTURE OUTLINE — fully implementable by extending stubs below.
 *
 * Data flow:
 *   Order data → local estimation formulas → AI narrative generation → stored with order
 *
 * Local formulas (business logic, NOT AI-generated):
 *   Plastic saved (g)  = Σ items × avgPlasticPerUnit × packagingFactor
 *   Carbon avoided (kg)= Σ items × (conventionalCarbonKg - sustainableCarbonKg)
 *   Local sourcing %   = (localItems / totalItems) × 100
 *
 * AI is used ONLY to produce the human-readable narrative from the numbers.
 */

const { callAI } = require('../../config/ai');
const logger = require('../../config/logger');

// ── Impact estimation constants (research-backed defaults) ─
const IMPACT_CONSTANTS = {
  plasticPerConventionalItemG:  45,   // avg grams of plastic per conventional product
  plasticPerSustainableItemG:    4,   // avg for sustainable alternatives
  carbonPerConventionalItemKg:  2.8,  // kg CO₂e per conventional unit (mfg + shipping)
  carbonPerSustainableItemKg:   0.9,  // kg CO₂e per sustainable unit
  localShippingRadiusKm:       200,   // threshold for "local sourcing"
};

// ── Pure calculation (no AI, deterministic) ────────────────
function calculateImpactMetrics(order) {
  const items = Array.isArray(order.items) ? order.items : [];
  
  let plasticSavedG   = 0;
  let carbonAvoidedKg = 0;
  let localItemCount  = 0;

  items.forEach(item => {
    const qty = item.quantity || 1;
    const isSustainable = item.sustainabilityFilters?.length > 0;
    const isLocal       = item.sourceDistanceKm != null && item.sourceDistanceKm <= IMPACT_CONSTANTS.localShippingRadiusKm;

    plasticSavedG += qty * (
      IMPACT_CONSTANTS.plasticPerConventionalItemG -
      (isSustainable ? IMPACT_CONSTANTS.plasticPerSustainableItemG : IMPACT_CONSTANTS.plasticPerConventionalItemG)
    );

    carbonAvoidedKg += qty * (
      IMPACT_CONSTANTS.carbonPerConventionalItemKg -
      (isSustainable ? IMPACT_CONSTANTS.carbonPerSustainableItemKg : IMPACT_CONSTANTS.carbonPerConventionalItemKg)
    );

    if (isLocal) localItemCount += qty;
  });

  const totalItems         = items.reduce((s, i) => s + (i.quantity || 1), 0);
  const localSourcingPct   = totalItems > 0 ? (localItemCount / totalItems) * 100 : 0;

  return {
    plasticSavedGrams: Math.max(0, Math.round(plasticSavedG)),
    carbonAvoidedKg:   Math.max(0, +carbonAvoidedKg.toFixed(3)),
    localSourcingPct:  +localSourcingPct.toFixed(1),
    totalItems,
  };
}

// ── AI narrative prompt ────────────────────────────────────
function buildNarrativePrompt(metrics, order) {
  return {
    system: `You are a sustainability communications specialist for Rayeva. 
Write a warm, engaging, data-backed impact statement for a customer's order.
Keep it to 2–3 sentences. Use specific numbers. Be positive and motivating.
Return ONLY the statement text, no JSON, no formatting.`,
    user: `Order #${order.orderNumber} impact metrics:
- Plastic saved: ${metrics.plasticSavedGrams}g (equivalent to ~${Math.round(metrics.plasticSavedGrams / 5)} plastic straws)
- Carbon avoided: ${metrics.carbonAvoidedKg} kg CO₂e (equivalent to driving ~${Math.round(metrics.carbonAvoidedKg * 4)} km)
- Local sourcing: ${metrics.localSourcingPct}% of items sourced within 200km
- Items ordered: ${metrics.totalItems}

Write a personalised impact statement for this customer.`,
  };
}

// ── Core service ───────────────────────────────────────────
async function generateImpactReport(order, db) {
  logger.info('[Impact] Generating impact report', { orderId: order.id });

  // Step 1: Calculate metrics locally (deterministic, testable)
  const metrics = calculateImpactMetrics(order);

  // Step 2: AI generates human-readable narrative only
  const { system, user } = buildNarrativePrompt(metrics, order);
  const { rawText } = await callAI({
    module:       'impact',
    systemPrompt: system,
    userPrompt:   user,
    db,
    logMeta:      { orderId: order.id },
  });

  // Step 3: Persist back to order
  const updated = await db.order.update({
    where: { id: order.id },
    data:  {
      plasticSavedGrams: metrics.plasticSavedGrams,
      carbonAvoidedKg:   metrics.carbonAvoidedKg,
      localSourcingPct:  metrics.localSourcingPct,
      impactStatement:   rawText.trim(),
    },
  });

  return {
    orderId:          order.id,
    metrics,
    impactStatement:  rawText.trim(),
    updatedAt:        updated.updatedAt,
  };
}

module.exports = { generateImpactReport, calculateImpactMetrics, IMPACT_CONSTANTS };
