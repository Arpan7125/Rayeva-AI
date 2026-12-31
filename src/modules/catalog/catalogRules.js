/** Checks on the model's classification. No AI here. */
const { UnusableAnswerError } = require('../../lib/errors');

const MIN_TAGS = 5;
const MAX_TAGS = 10;

const squash = (text) => String(text).toLowerCase().replace(/\s+/g, ' ').trim();
const toTag = (text) => String(text).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40);

/** Everything the seller wrote, which is the only evidence an eco claim can rest on. */
const sellerText = (product) => [product.name, product.description, product.materials, product.brand, product.additionalInfo]
  .filter(Boolean).map(squash).join('\n');

/** True when the text says the words at least once without a "not" just before them. */
function isStated(text, words) {
  for (let at = text.indexOf(words); at !== -1; at = text.indexOf(words, at + 1)) {
    const before = text.slice(Math.max(0, at - 24), at);
    if (!/\b(not|non|never|isn't|aren't|without being)\b[^.\n]*$/.test(before)) return true;
  }
  return false;
}

/** True when the quote itself says the opposite, such as "the pouch is not compostable". */
function denies(quote, filter) {
  return [filter, filter.replace('-', ' ')].some((words) => quote.includes(words) && !isStated(quote, words));
}

function applyCatalogRules(answer, product) {
  const seoTags = [...new Set(answer.seoTags.map(toTag).filter(Boolean))].slice(0, MAX_TAGS);
  if (seoTags.length < MIN_TAGS) {
    throw new UnusableAnswerError(`it had ${seoTags.length} usable tags and needs ${MIN_TAGS}`);
  }

  // Keep an eco claim only when its quote really appears in the seller's text.
  const text = sellerText(product);
  const claims = [];
  const rejectedClaims = [];
  for (const { filter, quote } of answer.claims) {
    if (claims.some((claim) => claim.filter === filter)) continue;
    const needle = squash(quote);
    if (needle.length >= 3 && isStated(text, needle) && !denies(needle, filter)) claims.push({ filter, quote: quote.trim() });
    else rejectedClaims.push(filter);
  }

  const { confidence } = answer;
  return {
    primaryCategory: answer.primaryCategory,
    subCategory: answer.subCategory.trim() || answer.primaryCategory,
    seoTags,
    claims,
    rejectedClaims: [...new Set(rejectedClaims)].filter((filter) => !claims.some((claim) => claim.filter === filter)),
    sustainabilityFilters: claims.map((claim) => claim.filter),
    confidence: confidence >= 0 && confidence <= 1 ? confidence : null,
    reasoning: answer.reasoning,
  };
}

module.exports = { applyCatalogRules, isStated, sellerText };
