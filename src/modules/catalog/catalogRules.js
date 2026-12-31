/** Checks on the model's classification. No AI here. */
const { UnusableAnswerError } = require('../../lib/errors');
const { CLAIM_PHRASES, sellerText, quoteSupports } = require('./claimEvidence');

const MIN_TAGS = 5;
const MAX_TAGS = 10;

const toTag = (text) => String(text).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40);

function applyCatalogRules(answer, product) {
  // Keep an eco claim only when its quote is in the seller's text and states that claim.
  const text = sellerText(product);
  const claims = [];
  const rejectedClaims = [];
  for (const { filter, quote } of answer.claims) {
    if (claims.some((claim) => claim.filter === filter)) continue;
    if (quoteSupports(text, filter, quote)) claims.push({ filter, quote: quote.trim() });
    else rejectedClaims.push(filter);
  }

  // A search tag is a claim too, so one that names an unproven claim is dropped.
  const unproven = Object.entries(CLAIM_PHRASES)
    .filter(([filter]) => !claims.some((claim) => claim.filter === filter))
    .flatMap(([, phrases]) => phrases.map(toTag));
  const seoTags = [...new Set(answer.seoTags.map(toTag).filter(Boolean))]
    .filter((tag) => !unproven.some((phrase) => `-${tag}-`.includes(`-${phrase}-`)))
    .slice(0, MAX_TAGS);
  if (seoTags.length < MIN_TAGS) {
    throw new UnusableAnswerError(`it had ${seoTags.length} usable tags and needs ${MIN_TAGS}`);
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

module.exports = { applyCatalogRules };
