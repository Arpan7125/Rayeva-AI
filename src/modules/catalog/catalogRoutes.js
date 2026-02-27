/**
 * src/modules/catalog/catalogRoutes.js
 * REST API for Module 1: AI Auto-Category & Tag Generator
 */

const express  = require('express');
const { body } = require('express-validator');
const router   = express.Router();

const { classifyProduct, CATEGORIES, SUSTAINABILITY_FILTERS } = require('./catalogService');
const { validateRequest } = require('../../middleware/validateRequest');
const { getPrisma }       = require('../../config/db');

// ── POST /api/catalog/classify ────────────────────────────
router.post(
  '/classify',
  [
    body('name').trim().notEmpty().withMessage('Product name is required'),
    body('description').trim().isLength({ min: 20 }).withMessage('Description must be at least 20 characters'),
    body('materials').optional().trim(),
    body('brand').optional().trim(),
    body('additionalInfo').optional().trim(),
  ],
  validateRequest,
  async (req, res) => {
    try {
      const db     = getPrisma();
      const result = await classifyProduct(req.body, db);
      res.status(201).json({ success: true, data: result });
    } catch (err) {
      res.status(500).json({ success: false, error: err.message });
    }
  }
);

// ── GET /api/catalog/meta ─────────────────────────────────
// Returns taxonomy options (useful for front-end dropdowns)
router.get('/meta', (_req, res) => {
  res.json({
    success: true,
    data: {
      categories: CATEGORIES,
      sustainabilityFilters: SUSTAINABILITY_FILTERS,
    },
  });
});

// ── GET /api/catalog/products ─────────────────────────────
router.get('/products', async (req, res) => {
  try {
    const db = getPrisma();
    const { category, filter, page = 1, limit = 20 } = req.query;

    const where = {};
    if (category) where.primaryCategory = category;
    if (filter)   where.sustainabilityFilters = { has: filter };

    const [products, total] = await Promise.all([
      db.product.findMany({
        where,
        skip:    (parseInt(page) - 1) * parseInt(limit),
        take:    parseInt(limit),
        orderBy: { createdAt: 'desc' },
        select:  {
          id: true, name: true, primaryCategory: true,
          subCategory: true, seoTags: true,
          sustainabilityFilters: true, categoryConfidence: true,
          createdAt: true,
        },
      }),
      db.product.count({ where }),
    ]);

    res.json({ success: true, data: products, meta: { total, page: +page, limit: +limit } });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

module.exports = router;
