/**
 * Rule-based stand-in for the model, used when no Claude key is set.
 * It ignores the budget on purpose, so the budget rules have something to do.
 */
const { PRODUCTS } = require('../../data/products');

const WORDS = {
  'Kitchen & Dining': ['kitchen', 'cafeteria', 'canteen', 'pantry', 'lunch', 'cutlery', 'plate', 'mug', 'bottle', 'dining', 'single-use'],
  'Office & Stationery': ['office', 'stationery', 'notebook', 'pen', 'paper', 'desk', 'welcome kit'],
  'Apparel & Accessories': ['gift', 'bag', 't-shirt', 'shirt', 'merch', 'welcome kit', 'uniform'],
  'Cleaning & Hygiene': ['clean', 'housekeeping', 'bin', 'waste', 'hygiene'],
  'Food & Beverages': ['tea', 'coffee', 'snack', 'food', 'beverage'],
  'Personal Care & Beauty': ['guest', 'hotel', 'toiletries', 'soap', 'bathroom'],
  'Home & Living': ['decor', 'candle', 'mat', 'lobby'],
  'Garden & Outdoor': ['plant', 'garden', 'green space'],
  'Wellness & Health': ['yoga', 'wellness', 'fitness'],
};

const PER_PRODUCT = { Low: 2, Medium: 2, High: 3 };

function sampleProposal(request) {
  const text = `${request.industry} ${request.requirements}`.toLowerCase();
  const matched = Object.keys(WORDS).filter((category) => (
    request.preferredCategories.includes(category) || WORDS[category].some((word) => text.includes(word))
  ));
  const categories = matched.length > 0 ? matched.slice(0, 3) : ['Office & Stationery', 'Kitchen & Dining'];
  const people = request.employees ?? 50;

  const items = categories.flatMap((category) => PRODUCTS
    .filter((product) => product.category === category)
    .sort((a, b) => b.filters.length - a.filters.length)
    .slice(0, PER_PRODUCT[request.sustainabilityPriority])
    .map((product) => ({
      productId: product.id,
      quantity: Math.max(1, Math.ceil(people / (product.price > 600 ? 4 : 1))),
      reason: `Matches ${category.toLowerCase()} and is ${product.filters.join(', ')}.`,
    })));

  return {
    title: `Sustainable supplies for ${request.clientName}`,
    summary: `A starting mix for ${request.clientName} covering ${categories.join(', ').toLowerCase()}, sized for ${people} people.`,
    items,
  };
}

module.exports = { sampleProposal };
