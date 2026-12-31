const test = require('node:test');
const assert = require('node:assert/strict');

const { enforceBudget } = require('../src/modules/proposal/budget');
const { PRODUCTS } = require('../src/data/products');

const draft = (...pairs) => pairs.map(([productId, quantity]) => ({ productId, quantity, reason: 'test' }));

test('a draft within budget is left alone', () => {
  const result = enforceBudget(draft(['OS-01', 10]), 5000);
  assert.equal(result.wasOverBudget, false);
  assert.equal(result.items[0].quantity, 10);
  assert.deepEqual(result.costBreakdown, { subtotal: 1200, discount: 120, shipping: 48, total: 1128 });
});

test('a total exactly at the budget counts as within it', () => {
  assert.equal(enforceBudget(draft(['OS-01', 10]), 1128).items[0].quantity, 10);
  assert.equal(enforceBudget(draft(['OS-01', 10]), 1127.99).items[0].quantity, 9);
});

test('an over-budget draft is scaled down to fit', () => {
  const result = enforceBudget(draft(['KD-01', 100], ['OS-01', 100]), 20000);
  assert.equal(result.wasOverBudget, true);
  assert.equal(result.items.length, 2);
  assert.ok(result.costBreakdown.total <= 20000);
  assert.ok(result.costBreakdown.total > 19000, 'most of the budget is still used');
});

// The old code kept one of every product and stored the total even when it was over the limit.
test('products are dropped when one of each is still too much', () => {
  const result = enforceBudget(draft(['WH-01', 1], ['FB-02', 1], ['OS-01', 5]), 1000);
  assert.ok(result.costBreakdown.total <= 1000);
  assert.ok(result.removed.some((r) => r.productId === 'WH-01' && r.why === 'did not fit the budget'));
  assert.ok(result.items.some((item) => item.productId === 'OS-01'));
});

test('nothing is returned when nothing fits', () => {
  assert.deepEqual(enforceBudget(draft(['WH-01', 3]), 1000).items, []);
});

test('unknown products and bad quantities are removed, repeats are merged', () => {
  const result = enforceBudget(draft(['NOPE', 5], ['OS-01', 0], ['OS-02', -4], ['OS-03', NaN], ['KD-04', 2], ['KD-04', 3]), 100000);
  assert.deepEqual(result.items.map((i) => [i.productId, i.quantity]), [['KD-04', 5]]);
  assert.equal(result.removed.length, 4);
});

test('no draft, however odd, ends up over budget', () => {
  let seed = 7;
  const random = (max) => { seed = (seed * 48271) % 2147483647; return seed % max; };
  for (let round = 0; round < 3000; round += 1) {
    const lines = Array.from({ length: 1 + random(10) }, () => [PRODUCTS[random(PRODUCTS.length)].id, 1 + random(10 ** (1 + random(5)))]);
    const budget = 1000 + random(200000) + random(100) / 100;
    const { items, costBreakdown: cost, budgetAllocation } = enforceBudget(draft(...lines), budget);
    assert.ok(cost.total <= budget, `${cost.total} > ${budget}`);
    const sum = items.reduce((total, item) => total + item.totalCost, 0);
    assert.ok(Math.abs(sum - cost.subtotal) < 0.001);
    assert.ok(Math.abs(Object.values(budgetAllocation).reduce((a, b) => a + b, 0) - sum) < 0.001);
    assert.ok(items.every((item) => Number.isInteger(item.quantity) && item.quantity >= 1));
  }
});
