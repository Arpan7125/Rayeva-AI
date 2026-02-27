/**
 * tests/catalog.test.js
 * Unit tests for Module 1 - AI Auto-Category & Tag Generator
 * Tests business logic WITHOUT hitting the AI API
 */

const { validateCatalogOutput } = require('../src/modules/catalog/catalogValidator');
const { CATEGORIES, SUSTAINABILITY_FILTERS } = require('../src/modules/catalog/catalogService');

const VALID_RULES = {
  allowedCategories: CATEGORIES,
  allowedFilters:    SUSTAINABILITY_FILTERS,
  minTags: 5,
  maxTags: 10,
};

describe('Catalog Validator', () => {
  test('accepts valid AI output', () => {
    const input = {
      primaryCategory: 'Kitchen & Dining',
      subCategory: 'Reusable Containers',
      seoTags: ['reusable-container', 'eco-friendly', 'bpa-free', 'food-storage', 'sustainable-kitchen'],
      sustainabilityFilters: ['plastic-free', 'recycled-material'],
      confidence: 0.95,
      reasoning: 'Product is clearly a kitchen storage item made from sustainable materials.',
    };
    const result = validateCatalogOutput(input, VALID_RULES);
    expect(result.primaryCategory).toBe('Kitchen & Dining');
    expect(result.seoTags.length).toBeGreaterThanOrEqual(5);
    expect(result.sustainabilityFilters).toContain('plastic-free');
  });

  test('throws when primaryCategory is invalid', () => {
    const input = {
      primaryCategory: 'Gadgets & Electronics', // not in list
      subCategory: 'Something',
      seoTags: ['a', 'b', 'c', 'd', 'e'],
      sustainabilityFilters: [],
      confidence: 0.8,
    };
    expect(() => validateCatalogOutput(input, VALID_RULES)).toThrow('primaryCategory');
  });

  test('removes invalid sustainability filters', () => {
    const input = {
      primaryCategory: 'Home & Living',
      subCategory: 'Decor',
      seoTags: ['eco', 'home', 'decor', 'green', 'sustainable'],
      sustainabilityFilters: ['plastic-free', 'not-a-real-filter', 'vegan'],
      confidence: 0.7,
    };
    const result = validateCatalogOutput(input, VALID_RULES);
    expect(result.sustainabilityFilters).toContain('plastic-free');
    expect(result.sustainabilityFilters).toContain('vegan');
    expect(result.sustainabilityFilters).not.toContain('not-a-real-filter');
  });

  test('deduplicates and sanitises SEO tags', () => {
    const input = {
      primaryCategory: 'Personal Care & Beauty',
      subCategory: 'Skincare',
      seoTags: ['Natural Soap', 'NATURAL SOAP', 'organic soap', 'vegan beauty', 'eco skincare', 'handmade-soap'],
      sustainabilityFilters: ['vegan'],
      confidence: 0.88,
    };
    const result = validateCatalogOutput(input, VALID_RULES);
    const uniqueTags = new Set(result.seoTags);
    expect(uniqueTags.size).toBe(result.seoTags.length); // no duplicates
    result.seoTags.forEach(t => expect(t).toBe(t.toLowerCase())); // all lowercase
  });

  test('clamps confidence to 0.5 if invalid', () => {
    const input = {
      primaryCategory: 'Office & Stationery',
      subCategory: 'Notebooks',
      seoTags: ['notebook', 'recycled', 'eco-paper', 'sustainable-stationery', 'zero-waste'],
      sustainabilityFilters: ['recycled-material'],
      confidence: 1.5, // invalid
    };
    const result = validateCatalogOutput(input, VALID_RULES);
    expect(result.confidence).toBe(0.5);
  });

  test('does case-insensitive category matching', () => {
    const input = {
      primaryCategory: 'kitchen & dining', // wrong case
      subCategory: 'Cookware',
      seoTags: ['cookware', 'sustainable', 'eco-friendly', 'non-toxic', 'kitchen'],
      sustainabilityFilters: [],
      confidence: 0.9,
    };
    const result = validateCatalogOutput(input, VALID_RULES);
    expect(result.primaryCategory).toBe('Kitchen & Dining');
  });
});
