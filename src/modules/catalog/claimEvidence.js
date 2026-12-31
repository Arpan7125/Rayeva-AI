/**
 * Decides whether a seller's text really states an eco claim. No AI here.
 *
 * A claim needs one of its own phrases, as a whole word, in a sentence that does
 * not deny it. When unsure it says no: a missing claim does less harm than a
 * false one. It reads words, not meaning, so unusual wording can still fool it.
 */
const CLAIM_PHRASES = {
  'plastic-free': ['plastic-free', 'plastic free', 'no plastic', 'without plastic', 'without any plastic'],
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
  'locally-sourced': ['locally sourced', 'locally-sourced', 'locally made', 'made locally', 'sourced locally'],
};

const squash = (text) => String(text).toLowerCase()
  .replace(/[‘’ʼ]/g, "'").replace(/[‐‑‒–—]/g, '-').replace(/\s+/g, ' ').trim();

/** Everything the seller wrote, one field per line. */
const sellerText = (product) => [product.name, product.description, product.materials, product.brand, product.additionalInfo]
  .filter(Boolean).map(squash).join('\n');

// These deny the claim from anywhere earlier in the sentence...
const DENIES_SENTENCE = /\b(not|never|cannot|nor|neither|previously|formerly|hopes?|hoping|aims?|aiming|plans?|planning|goal|target|will be|become|becoming)\b|n't\b/;
// ...and these only within the same part of it: "no additives, vegan" is a vegan claim.
const DENIES_CLAUSE = /\b(no|without|free (of|from)|lacks?|lacking|instead of|unlike|less than|can be|to be|0 ?%)(?!\w)/;

function isDenied(text, start, end) {
  const sentence = text.slice(0, start).split(/[.!?\n]/).pop().split(/\bbut\b/).pop().replace(/\bnot only\b/g, '');
  if (/\bnon[- ]?$/.test(sentence) || DENIES_SENTENCE.test(sentence)) return true;
  if (DENIES_CLAUSE.test(sentence.split(/[,;:]/).pop())) return true;
  return /^\s*[:?=-]\s*(no|not|none|false)\b/.test(text.slice(end));
}

/** True when text between from and to states the claim. */
function statesClaim(text, filter, from = 0, to = text.length) {
  return CLAIM_PHRASES[filter].some((phrase) => {
    for (const match of text.matchAll(new RegExp(`(?<![a-z0-9])${phrase}(?![a-z0-9])`, 'g'))) {
      const end = match.index + phrase.length;
      if (match.index >= from && end <= to && !isDenied(text, match.index, end)) return true;
    }
    return false;
  });
}

/** True when the quote is in the seller's text and, read in place, states the claim. */
function quoteSupports(text, filter, quote) {
  const needle = squash(quote);
  if (!needle) return false;
  for (let at = text.indexOf(needle); at !== -1; at = text.indexOf(needle, at + 1)) {
    if (statesClaim(text, filter, at, at + needle.length)) return true;
  }
  return false;
}

module.exports = { CLAIM_PHRASES, sellerText, statesClaim, quoteSupports };
