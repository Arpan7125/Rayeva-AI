/**
 * tests/impact.test.js
 * Unit tests for Module 3 - pure impact calculation (no AI)
 */

const { calculateImpactMetrics, IMPACT_CONSTANTS } = require('../src/modules/reporting/impactService');

describe('Impact Metrics Calculator', () => {
  test('calculates plastic saved for sustainable items', () => {
    const order = {
      items: [
        { quantity: 2, sustainabilityFilters: ['plastic-free'], sourceDistanceKm: 50 },
        { quantity: 1, sustainabilityFilters: ['compostable'], sourceDistanceKm: 300 },
      ],
    };
    const metrics = calculateImpactMetrics(order);
    expect(metrics.plasticSavedGrams).toBeGreaterThan(0);
    expect(metrics.carbonAvoidedKg).toBeGreaterThan(0);
  });

  test('returns 0 plastic saved for conventional items', () => {
    const order = {
      items: [
        { quantity: 1, sustainabilityFilters: [], sourceDistanceKm: 500 },
      ],
    };
    const metrics = calculateImpactMetrics(order);
    expect(metrics.plasticSavedGrams).toBe(0);
    expect(metrics.carbonAvoidedKg).toBe(0);
  });

  test('calculates local sourcing percentage correctly', () => {
    const order = {
      items: [
        { quantity: 2, sustainabilityFilters: ['organic'], sourceDistanceKm: 100 }, // local
        { quantity: 2, sustainabilityFilters: ['organic'], sourceDistanceKm: 500 }, // not local
      ],
    };
    const metrics = calculateImpactMetrics(order);
    expect(metrics.localSourcingPct).toBe(50);
  });

  test('handles empty items gracefully', () => {
    const order = { items: [] };
    const metrics = calculateImpactMetrics(order);
    expect(metrics.plasticSavedGrams).toBe(0);
    expect(metrics.carbonAvoidedKg).toBe(0);
    expect(metrics.localSourcingPct).toBe(0);
  });

  test('never returns negative values', () => {
    const order = {
      items: [{ quantity: 5, sustainabilityFilters: [], sourceDistanceKm: 100 }],
    };
    const metrics = calculateImpactMetrics(order);
    expect(metrics.plasticSavedGrams).toBeGreaterThanOrEqual(0);
    expect(metrics.carbonAvoidedKg).toBeGreaterThanOrEqual(0);
  });
});
