/**
 * Impact estimate for an order. The figures come from fixed formulas. The model
 * writes the words around placeholders and never the figures themselves; its text
 * is thrown away if a placeholder is missing or it adds a number of its own.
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

/** What the model writes, and what code puts there: figure and unit together. */
const placeholders = (m) => ({
  '{items}': `${m.totalItems} items`,
  '{plastic}': `${m.plasticSavedGrams} g of plastic`,
  '{carbon}': `${m.carbonAvoidedKg} kg of CO2e`,
  '{local}': `${m.localSourcingPct}% of the items`,
});

const NUMBER_WORDS = /\b(one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|\w+teen|twenty|thirty|forty|fifty|sixty|seventy|eighty|ninety|hundreds?|thousands?|millions?|billions?|dozens?|half|quarter|third|double|twice|triple|tons?|tonnes?|percent)\b/i;

/** The finished note, or null when the draft cannot be trusted. */
function fillStatement(draft, metrics) {
  let rest = draft;
  let filled = draft.trim();
  for (const [placeholder, value] of Object.entries(placeholders(metrics))) {
    if (draft.split(placeholder).length !== 2) return null;
    rest = rest.replace(placeholder, '');
    filled = filled.replace(placeholder, value);
  }
  if (/[\p{N}{}]/u.test(rest) || NUMBER_WORDS.test(rest)) return null;
  return filled;
}

const SAMPLE_DRAFT = 'We estimate this order of {items} avoided {plastic} and {carbon}. {local} came from nearby.';

const SYSTEM = `You write short order impact notes for Rayeva, a store for sustainable products.

Write 2 to 3 plain, friendly sentences for the customer. You are not given the figures. Use each of these placeholders exactly once, and code will replace them:
{items} becomes, for example, "4 items"
{plastic} becomes "120 g of plastic"
{carbon} becomes "5 kg of CO2e"
{local} becomes "75% of the items", the share that came from nearby

The figures may be zero, so do not call them large or impressive. Call them estimates. Write no numbers, number words or comparisons of your own.`;

async function reportImpact(order, { db, ai }) {
  const metrics = calculateImpact(order.items);
  const { answer, source } = await ai.ask({
    module: 'impact',
    schema: z.object({ statement: z.string() }),
    system: SYSTEM,
    user: 'Write the note.',
    db,
    sample: () => ({ statement: SAMPLE_DRAFT }),
    logMeta: { orderId: order.id },
  });

  const accepted = fillStatement(answer.statement, metrics);
  const statement = accepted ?? fillStatement(SAMPLE_DRAFT, metrics);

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

module.exports = { reportImpact, calculateImpact, fillStatement };
