/**
 * src/modules/catalog/catalogValidator.js
 * Pure business-logic validation for AI catalog output.
 * Validates, sanitises, and enforces constraints — no AI involved.
 */

/**
 * @param {object} aiOutput            - Raw parsed AI JSON
 * @param {object} rules
 * @param {string[]} rules.allowedCategories
 * @param {string[]} rules.allowedFilters
 * @param {number}   rules.minTags
 * @param {number}   rules.maxTags
 * @returns {object} - Validated and sanitised output
 * @throws  {Error}  - If mandatory fields are missing or invalid
 */
function validateCatalogOutput(aiOutput, rules) {
  const errors = [];

  // ── Primary category ──────────────────────────────────────
  if (!aiOutput.primaryCategory) {
    errors.push('primaryCategory is missing');
  } else if (!rules.allowedCategories.includes(aiOutput.primaryCategory)) {
    // Fuzzy fallback: case-insensitive match
    const matched = rules.allowedCategories.find(
      c => c.toLowerCase() === aiOutput.primaryCategory.toLowerCase()
    );
    if (matched) {
      aiOutput.primaryCategory = matched;
    } else {
      errors.push(`primaryCategory "${aiOutput.primaryCategory}" is not in the allowed list`);
    }
  }

  // ── SEO tags ──────────────────────────────────────────────
  if (!Array.isArray(aiOutput.seoTags)) {
    errors.push('seoTags must be an array');
  } else {
    // Sanitise: lowercase, trim, remove empties, deduplicate
    aiOutput.seoTags = [...new Set(
      aiOutput.seoTags
        .map(t => String(t).toLowerCase().trim().replace(/\s+/g, '-'))
        .filter(t => t.length > 0)
    )].slice(0, rules.maxTags);

    if (aiOutput.seoTags.length < rules.minTags) {
      errors.push(`seoTags must have at least ${rules.minTags} items, got ${aiOutput.seoTags.length}`);
    }
  }

  // ── Sustainability filters ────────────────────────────────
  if (!Array.isArray(aiOutput.sustainabilityFilters)) {
    aiOutput.sustainabilityFilters = [];
  } else {
    // Only keep allowed filters, case-insensitive
    aiOutput.sustainabilityFilters = aiOutput.sustainabilityFilters
      .map(f => {
        const normalised = String(f).toLowerCase().trim();
        return rules.allowedFilters.find(af => af.toLowerCase() === normalised) || null;
      })
      .filter(Boolean);
  }

  // ── Confidence score ──────────────────────────────────────
  if (typeof aiOutput.confidence !== 'number' || aiOutput.confidence < 0 || aiOutput.confidence > 1) {
    aiOutput.confidence = 0.5; // safe default
  }

  // ── Sub-category fallback ─────────────────────────────────
  if (!aiOutput.subCategory) {
    aiOutput.subCategory = aiOutput.primaryCategory;
  }

  if (errors.length > 0) {
    throw new Error(`Catalog validation failed:\n${errors.join('\n')}`);
  }

  return aiOutput;
}

module.exports = { validateCatalogOutput };
