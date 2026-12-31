/**
 * Impact estimate for an order. The figures come from fixed formulas; the model
 * only words them, and its text is thrown away if it contains any other number.
 *
 * ASSUMPTIONS are placeholders chosen for this project. They have no published
 * source, so the results show how the feature works and must not be advertised.
 */
const { z } = require('zod');

const ASSUMPTIONS = {
  plasticPerConventionalItemG: 45,
  plasticPerAlternativeItemG: 4,
  carbonPerConventionalItemKg: 2.8,
  carbonPerAlternativeItemKg: 0.9,
  localRadiusKm: 200,
};

// "vegan" or "fair-trade" say nothing about plastic or carbon, so they do not count.
const LESS_PLASTIC = ['plastic-free', 'compostable', 'zero-waste'];
const LESS_CARBON = ['carbon-neutral', 'recycled-material', 'upcycled', 'zero-waste', 'plastic-free', 'compostable'];

const round = (value, digits) => Number(value.toFixed(digits));

function calculateImpact(items) {
  let plastic = 0;
  let carbon = 0;
  let local = 0;
  let count = 0;
  for (const { quantity, sustainabilityFilters = [], sourceDistanceKm } of items) {
    count += quantity;
    if (sustainabilityFilters.some((f) => LESS_PLASTIC.includes(f))) {
      plastic += quantity * (ASSUMPTIONS.plasticPerConventionalItemG - ASSUMPTIONS.plasticPerAlternativeItemG);
    }
    if (sustainabilityFilters.some((f) => LESS_CARBON.includes(f))) {
      carbon += quantity * (ASSUMPTIONS.carbonPerConventionalItemKg - ASSUMPTIONS.carbonPerAlternativeItemKg);
    }
    if (sourceDistanceKm != null && sourceDistanceKm <= ASSUMPTIONS.localRadiusKm) local += quantity;
  }
  return {
    plasticSavedGrams: Math.round(plastic),
    carbonAvoidedKg: round(carbon, 1),
    localSourcingPct: count > 0 ? round((local / count) * 100, 1) : 0,
    totalItems: count,
  };
}

const plainStatement = (m) => `We estimate this order of ${m.totalItems} items avoided ${m.plasticSavedGrams} g of plastic and ${m.carbonAvoidedKg} kg of CO2e. ${m.localSourcingPct}% of the items came from within ${ASSUMPTIONS.localRadiusKm} km.`;

/** True when every number in the text is one we calculated. */
function onlyUsesOurNumbers(text, metrics) {
  const allowed = new Set([...Object.values(metrics), ASSUMPTIONS.localRadiusKm]);
  const numbers = text.replace(/CO2e?/gi, '').replace(/(\d),(?=\d)/g, '$1').match(/\d+(\.\d+)?/g) ?? [];
  return numbers.every((number) => allowed.has(Number(number)));
}

const SYSTEM = `You write short order impact notes for Rayeva, a store for sustainable products.

Write 2 to 3 plain, friendly sentences using the figures you are given. Call them estimates. Write figures as digits, exactly as given, and add no other numbers, comparisons or claims.`;

async function reportImpact(order, { db, ai }) {
  const metrics = calculateImpact(order.items);
  const { answer, source } = await ai.ask({
    module: 'impact',
    schema: z.object({ statement: z.string() }),
    system: SYSTEM,
    user: `Items: ${metrics.totalItems}
Plastic avoided: ${metrics.plasticSavedGrams} g
CO2e avoided: ${metrics.carbonAvoidedKg} kg
Sourced within ${ASSUMPTIONS.localRadiusKm} km: ${metrics.localSourcingPct}%`,
    db,
    sample: () => ({ statement: plainStatement(metrics) }),
    logMeta: { orderId: order.id },
  });

  const accepted = onlyUsesOurNumbers(answer.statement, metrics);
  const statement = accepted ? answer.statement.trim() : plainStatement(metrics);

  await db.order.update({
    where: { id: order.id },
    data: {
      plasticSavedGrams: metrics.plasticSavedGrams,
      carbonAvoidedKg: metrics.carbonAvoidedKg,
      localSourcingPct: metrics.localSourcingPct,
      impactStatement: statement,
    },
  });
  return { orderNumber: order.orderNumber, source: accepted ? source : 'template', metrics, statement, assumptions: ASSUMPTIONS };
}

module.exports = { reportImpact, calculateImpact, onlyUsesOurNumbers, ASSUMPTIONS };
