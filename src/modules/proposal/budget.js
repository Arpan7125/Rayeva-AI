/**
 * Budget rules. No AI here: the model picks products and quantities, and this
 * file decides the prices, the totals and whether the proposal fits.
 *
 * Money is counted in paise (whole numbers) so rounding cannot push a total
 * over the limit.
 */
const { PRODUCTS_BY_ID } = require('../../data/products');

const DISCOUNT_RATE = 0.10;
const SHIPPING_RATE = 0.04;
const MAX_QUANTITY = 100000;

const toPaise = (rupees) => Math.round(rupees * 100);
const toRupees = (paise) => paise / 100;

/** Keep only known products, merge repeats, and force whole quantities. */
function cleanLines(draft) {
  const lines = new Map();
  const removed = [];
  for (const { productId, quantity, reason } of draft) {
    const product = PRODUCTS_BY_ID.get(productId);
    const wanted = Math.floor(Number(quantity));
    if (!product || !(wanted >= 1)) {
      removed.push({ productId, why: product ? 'quantity was below 1' : 'not in the catalogue' });
      continue;
    }
    const existing = lines.get(productId);
    lines.set(productId, {
      product,
      quantity: Math.min(MAX_QUANTITY, (existing?.quantity ?? 0) + wanted),
      reason: existing?.reason ?? reason ?? '',
    });
  }
  return { lines: [...lines.values()], removed };
}

function costOf(lines) {
  const subtotal = lines.reduce((sum, line) => sum + toPaise(line.product.price) * line.quantity, 0);
  const discount = Math.round(subtotal * DISCOUNT_RATE);
  const shipping = Math.round(subtotal * SHIPPING_RATE);
  return { subtotal, discount, shipping, total: subtotal - discount + shipping };
}

/**
 * Return lines whose total is at or under the budget.
 *
 * Quantities shrink in proportion, never below 1. If one of everything still
 * costs too much, the dearest product is dropped and the rest are scaled again
 * from the quantities first asked for. An empty result means nothing fits.
 */
function fitToBudget(lines, budgetPaise) {
  let kept = lines;
  while (kept.length > 0) {
    const { total } = costOf(kept);
    if (total <= budgetPaise) return kept;

    const ratio = budgetPaise / total;
    const scaled = kept.map((line) => ({ ...line, quantity: Math.max(1, Math.floor(line.quantity * ratio)) }));

    // Lines held at 1 can leave the total slightly over: take single units off.
    while (costOf(scaled).total > budgetPaise) {
      const reducible = scaled.filter((line) => line.quantity > 1);
      if (reducible.length === 0) break;
      reducible.reduce((a, b) => (b.product.price > a.product.price ? b : a)).quantity -= 1;
    }
    if (costOf(scaled).total <= budgetPaise) return scaled;

    const dearest = kept.reduce((a, b) => (b.product.price > a.product.price ? b : a));
    kept = kept.filter((line) => line !== dearest);
  }
  return [];
}

const costInRupees = (lines) => Object.fromEntries(
  Object.entries(costOf(lines)).map(([key, paise]) => [key, toRupees(paise)]),
);

/** Apply every rule to the model's draft. */
function enforceBudget(draft, budgetLimit) {
  const { lines, removed } = cleanLines(draft);
  const kept = fitToBudget(lines, Math.floor(budgetLimit * 100 + 1e-6));

  for (const line of lines) {
    if (!kept.some((other) => other.product.id === line.product.id)) {
      removed.push({ productId: line.product.id, name: line.product.name, why: 'did not fit the budget' });
    }
  }

  const asked = new Map(lines.map((line) => [line.product.id, line.quantity]));
  const items = kept.map(({ product, quantity, reason }) => ({
    productId: product.id,
    productName: product.name,
    category: product.category,
    sustainabilityFilters: product.filters,
    quantity,
    draftQuantity: asked.get(product.id),
    unitCost: product.price,
    totalCost: toRupees(toPaise(product.price) * quantity),
    reason,
  }));

  const budgetAllocation = {};
  for (const item of items) {
    budgetAllocation[item.category] = toRupees(toPaise(budgetAllocation[item.category] ?? 0) + toPaise(item.totalCost));
  }

  return {
    items,
    removed,
    budgetAllocation,
    costBreakdown: costInRupees(kept),
    draftTotal: costInRupees(lines).total,
    wasOverBudget: toPaise(costInRupees(lines).total) > Math.floor(budgetLimit * 100 + 1e-6),
  };
}

module.exports = { enforceBudget, DISCOUNT_RATE, SHIPPING_RATE };
