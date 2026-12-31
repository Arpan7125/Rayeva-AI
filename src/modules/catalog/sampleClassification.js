/** Rule-based stand-in for the model, used when no Claude key is set. */
const { isStated, sellerText } = require('./catalogRules');

const CATEGORY_WORDS = {
  'Kitchen & Dining': ['cutlery', 'fork', 'spoon', 'plate', 'bottle', 'mug', 'kitchen', 'lunch', 'straw', 'bowl', 'cookware'],
  'Personal Care & Beauty': ['toothbrush', 'soap', 'shampoo', 'skin', 'hair', 'razor', 'lotion', 'face'],
  'Home & Living': ['candle', 'cushion', 'rug', 'decor', 'lamp', 'bedsheet', 'curtain'],
  'Office & Stationery': ['notebook', 'pen', 'pencil', 'paper', 'desk', 'stationery', 'diary'],
  'Food & Beverages': ['tea', 'coffee', 'snack', 'honey', 'spice', 'juice', 'edible'],
  'Apparel & Accessories': ['shirt', 'tote', 'bag', 'scarf', 'dress', 'wallet', 'socks', 'wear'],
  'Baby & Kids': ['baby', 'toddler', 'kids', 'toy', 'diaper', 'crib'],
  'Garden & Outdoor': ['garden', 'seed', 'planter', 'compost bin', 'camping'],
  'Cleaning & Hygiene': ['cleaner', 'detergent', 'scrubber', 'dishwash', 'bin liner', 'mop'],
  'Wellness & Health': ['yoga', 'massage', 'supplement', 'essential oil', 'meditation'],
};

const CLAIM_PHRASES = {
  'plastic-free': ['plastic-free', 'plastic free', 'no plastic', 'without plastic'],
  'compostable': ['compostable'],
  'vegan': ['vegan'],
  'recycled-material': ['recycled'],
  'organic': ['organic'],
  'zero-waste': ['zero-waste', 'zero waste'],
  'fair-trade': ['fair-trade', 'fair trade', 'fairtrade'],
  'biodegradable': ['biodegradable'],
  'upcycled': ['upcycled'],
  'carbon-neutral': ['carbon-neutral', 'carbon neutral'],
  'cruelty-free': ['cruelty-free', 'cruelty free'],
  'locally-sourced': ['locally sourced', 'locally-sourced', 'locally made'],
};

const STOP_WORDS = new Set('a an and are as at by each for from in into is it its made of on or our set that the this to with your comes includes including not no'.split(' '));

function sampleClassification(product) {
  const text = sellerText(product);
  const scores = Object.entries(CATEGORY_WORDS)
    .map(([category, words]) => ({ category, hits: words.filter((word) => new RegExp(`\\b${word}(s|es)?\\b`).test(text)) }))
    .sort((a, b) => b.hits.length - a.hits.length);
  const [best] = scores;
  const found = best.hits.length > 0;
  const category = found ? best.category : 'Home & Living';

  // Quote the whole sentence: "plastic-free packaging" says less than "plastic-free".
  const sentences = text.split(/[.\n]/).map((part) => part.trim()).filter(Boolean);
  const claims = Object.entries(CLAIM_PHRASES)
    .map(([filter, phrases]) => ({ filter, quote: sentences.find((sentence) => phrases.some((phrase) => isStated(sentence, phrase))) }))
    .filter((claim) => claim.quote);

  const words = text.split(/[^a-z]+/).filter((word) => word.length > 3 && !STOP_WORDS.has(word));
  const nameWords = product.name.toLowerCase().split(/[^a-z0-9]+/).filter(Boolean);
  const seoTags = [...new Set([
    nameWords.join('-'), ...claims.map((claim) => claim.filter), ...words, 'sustainable-product', 'eco-friendly-shop', 'online-india', 'everyday-use', 'gift-idea',
  ])].slice(0, 8);

  return {
    primaryCategory: category,
    subCategory: found ? `${best.hits[0][0].toUpperCase()}${best.hits[0].slice(1)}` : category,
    seoTags,
    claims,
    confidence: found ? Math.min(0.9, 0.4 + best.hits.length * 0.15) : 0.2,
    reasoning: found
      ? `Matched the words ${best.hits.join(', ')}.`
      : 'No known product word was found, so this category is a guess.',
  };
}

module.exports = { sampleClassification };
