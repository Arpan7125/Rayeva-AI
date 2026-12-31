const test = require('node:test');
const assert = require('node:assert/strict');

const { applyCatalogRules } = require('../src/modules/catalog/catalogRules');
const { sampleClassification } = require('../src/modules/catalog/sampleClassification');
const { calculateImpact, fillStatement } = require('../src/modules/impact/impactService');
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

test('a claim needs its own words, whatever is quoted', () => {
  const kept = (filter, text, quote = text) => applyCatalogRules(answer({ claims: [{ filter, quote }] }), { name: 'Item', description: text })
    .sustainabilityFilters.includes(filter);
  for (const [filter, text] of [
    ['organic', 'A bamboo toothbrush for daily use.'],
    ['compostable', 'The pouch isn’t compostable'],
    ['vegan', "It doesn't count as vegan"],
    ['vegan', 'This cannot be called vegan'],
    ['organic', 'Contains no organic cotton'],
    ['organic', 'Made without organic cotton'],
    ['organic', 'Made from inorganic pigments'],
    ['organic', 'Uses non-organic cotton'],
    ['compostable', 'Compostable: no.'],
    ['compostable', 'It is not certified by any laboratory as compostable'],
    ['vegan', 'Previously vegan, now made with milk'],
    ['carbon-neutral', 'We hope to be carbon neutral by 2040'],
    ['recycled-material', 'It can be recycled after use'],
    ['recycled-material', 'The box is not recycled'],
    ['locally-sourced', 'It is not made locally'],
    ['fair-trade', 'It is not fairtrade'],
    ['vegan', 'Vegan? No.'],
    ['vegan', 'It is free of vegan leather'],
    ['organic', '0% organic'],
  ]) assert.equal(kept(filter, text), false, text);
  for (const [filter, text] of [
    ['vegan', 'Non-toxic vegan glue'],
    ['plastic-free', 'Non-stick, plastic-free frying pan'],
    ['plastic-free', 'Contains no plastic at all'],
    ['organic', 'Not only organic but also fair trade'],
    ['fair-trade', 'Not only organic but also fair trade'],
    ['vegan', 'Why not go vegan? This bag is vegan.'],
    ['vegan', 'No additives, vegan'],
    ['organic', '100% organic cotton'],
  ]) assert.equal(kept(filter, text), true, text);
  assert.ok(kept('vegan', 'It’s vegan', "It's vegan"));
});

test('a search tag cannot make a claim the seller did not', () => {
  const result = applyCatalogRules(answer({
    seoTags: ['vegan-brush', 'organic', 'organic-cotton-brush', 'plastic-free', 'a', 'b', 'c', 'd'], claims: [{ filter: 'vegan', quote: 'vegan' }],
  }), PRODUCT);
  assert.deepEqual(result.seoTags, ['vegan-brush', 'a', 'b', 'c', 'd']);
  const denied = { name: 'Set', description: 'This set contains no organic cotton.' };
  assert.ok(!applyCatalogRules(sampleClassification(denied), denied).seoTags.includes('organic'));
});

test('impact text cannot carry figures of its own', () => {
  const metrics = { plasticSavedGrams: 0, carbonAvoidedKg: 5.7, localSourcingPct: 75, totalItems: 4 };
  const good = 'This order of {items} avoided {plastic} and {carbon}. {local} came from nearby.';
  assert.equal(fillStatement(good, metrics), 'This order of 4 items avoided 0 g of plastic and 5.7 kg of CO2e. 75% of the items came from nearby.');
  for (const bad of ['', 'You did well.', good.replace('{local}', 'Most'), `${good} {plastic}`, `${good} {trees}`,
    `${good} Like planting seven trees.`, `${good} You saved 4 trees.`, `${good} You saved ٩٩ trees.`, `${good} Half a tonne!`]) {
    assert.equal(fillStatement(bad, metrics), null, bad);
  }
});

test('settings are checked at start', () => {
  assert.throws(() => readEnv({}), /DATABASE_URL/);
  assert.throws(() => readEnv({ DEMO_MODE: 'true', TRUST_PROXY_HOPS: 'true' }), /TRUST_PROXY_HOPS/);
  assert.equal(readEnv({ DATABASE_URL: 'x' }).host, '127.0.0.1');
  assert.equal(readEnv({ DEMO_MODE: 'true', USE_CLAUDE: 'true' }).useClaude, false, 'the demo never calls Claude');
});
