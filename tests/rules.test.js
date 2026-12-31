const test = require('node:test');
const assert = require('node:assert/strict');

const { applyCatalogRules } = require('../src/modules/catalog/catalogRules');
const { sampleClassification } = require('../src/modules/catalog/sampleClassification');
const { calculateImpact, onlyUsesOurNumbers } = require('../src/modules/impact/impactService');
const { readEnv } = require('../src/config/env');
const { PRODUCT } = require('./helpers');

const answer = (changes) => ({
  primaryCategory: 'Personal Care & Beauty', subCategory: 'Toothbrushes', reasoning: 'x', confidence: 0.9,
  seoTags: ['one', 'two', 'three', 'four', 'five'], claims: [], ...changes,
});

test('an eco claim is kept only when the seller wrote the quoted words', () => {
  const result = applyCatalogRules(answer({
    claims: [{ filter: 'vegan', quote: 'A  VEGAN toothbrush' }, { filter: 'organic', quote: 'certified organic' }, { filter: 'plastic-free', quote: '' }],
  }), PRODUCT);
  assert.deepEqual(result.sustainabilityFilters, ['vegan']);
  assert.deepEqual(result.rejectedClaims, ['organic', 'plastic-free']);
});

test('a quote taken out of "not compostable" does not count', () => {
  for (const quote of ['compostable', 'Not compostable', 'handle. Not compostable.', 'bamboo handle. not compostable']) {
    assert.deepEqual(applyCatalogRules(answer({ claims: [{ filter: 'compostable', quote }] }), PRODUCT).sustainabilityFilters, [], quote);
  }
  const both = { name: 'Box', description: 'The lid is not compostable. The base is compostable.' };
  assert.deepEqual(applyCatalogRules(answer({ claims: [{ filter: 'compostable', quote: 'compostable' }] }), both).sustainabilityFilters, ['compostable']);
});

test('tags are cleaned, de-duplicated and capped, and too few is an error', () => {
  const tags = applyCatalogRules(answer({ seoTags: ['Eco Brush', 'eco-brush', '<b>x</b>', 'c', 'd', 'e', 'f', 'g', 'h', 'i', 'j', 'k'] }), PRODUCT).seoTags;
  assert.equal(tags.length, 10);
  assert.deepEqual(tags.slice(0, 2), ['eco-brush', 'b-x-b']);
  assert.throws(() => applyCatalogRules(answer({ seoTags: ['a', 'A', '!!', 'b'] }), PRODUCT), /2 usable tags/);
});

test('an impossible confidence is dropped, not replaced with a made-up one', () => {
  assert.equal(applyCatalogRules(answer({ confidence: 1.5 }), PRODUCT).confidence, null);
});

test('the sample classifier ignores negated claims and admits when it is guessing', () => {
  const claims = sampleClassification(PRODUCT).claims.map((claim) => claim.filter);
  assert.deepEqual(claims, ['vegan']);
  const guess = sampleClassification({ name: 'Zzz', description: 'Something nobody has heard of before' });
  assert.ok(guess.confidence < 0.3);
  assert.ok(applyCatalogRules(guess, { name: 'Zzz', description: 'Something nobody has heard of before' }).seoTags.length >= 5);
});

test('impact counts only attributes that say something about plastic or carbon', () => {
  const impact = (sustainabilityFilters, sourceDistanceKm = 500) => calculateImpact([{ quantity: 2, sustainabilityFilters, sourceDistanceKm }]);
  assert.deepEqual(impact(['plastic-free'], 50), { plasticSavedGrams: 82, carbonAvoidedKg: 3.8, localSourcingPct: 100, totalItems: 2 });
  assert.deepEqual(impact(['vegan', 'fair-trade']), { plasticSavedGrams: 0, carbonAvoidedKg: 0, localSourcingPct: 0, totalItems: 2 });
  assert.equal(calculateImpact([]).localSourcingPct, 0);
});

test('impact text with a number we did not calculate is refused', () => {
  const metrics = { plasticSavedGrams: 1200, carbonAvoidedKg: 3.8, localSourcingPct: 50, totalItems: 4 };
  assert.ok(onlyUsesOurNumbers('About 1,200 g of plastic and 3.8 kg of CO2e avoided.', metrics));
  assert.ok(!onlyUsesOurNumbers('That is like planting 7 trees.', metrics));
});

test('settings are checked at start', () => {
  assert.throws(() => readEnv({}), /DATABASE_URL/);
  assert.throws(() => readEnv({ DEMO_MODE: 'true', TRUST_PROXY_HOPS: 'true' }), /TRUST_PROXY_HOPS/);
  assert.equal(readEnv({ DATABASE_URL: 'x' }).host, '127.0.0.1');
  assert.equal(readEnv({ DEMO_MODE: 'true', USE_CLAUDE: 'true' }).useClaude, false, 'the demo never calls Claude');
});
