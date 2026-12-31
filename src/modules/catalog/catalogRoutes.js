const express = require('express');
const { z } = require('zod');

const { CATEGORIES, SUSTAINABILITY_FILTERS } = require('../../data/taxonomy');
const { route, parse } = require('../../lib/http');
const { classifyProduct } = require('./catalogService');

const router = express.Router();
const optionalText = z.string().trim().max(300).default('');

const productRequest = z.object({
  name: z.string().trim().min(1, 'Product name is required').max(120),
  description: z.string().trim().min(20, 'Description must be at least 20 characters').max(2000),
  materials: optionalText,
  brand: optionalText,
  additionalInfo: optionalText,
});

const listQuery = z.object({
  category: z.enum(CATEGORIES).optional(),
  filter: z.enum(SUSTAINABILITY_FILTERS).optional(),
  page: z.coerce.number().int().min(1).max(10000).default(1),
  limit: z.coerce.number().int().min(1).max(50).default(20),
});

router.post('/classify', route(async (req, res) => {
  const data = await classifyProduct(parse(productRequest, req.body), req.ctx);
  res.status(201).json({ success: true, data });
}));

router.get('/meta', (_req, res) => {
  res.json({ success: true, data: { categories: CATEGORIES, sustainabilityFilters: SUSTAINABILITY_FILTERS } });
});

router.get('/products', route(async (req, res) => {
  const { category, filter, page, limit } = parse(listQuery, req.query);
  const where = {
    ...(category && { primaryCategory: category }),
    ...(filter && { sustainabilityFilters: { has: filter } }),
  };
  const [products, total] = await Promise.all([
    req.ctx.db.product.findMany({ where, skip: (page - 1) * limit, take: limit, orderBy: { createdAt: 'desc' } }),
    req.ctx.db.product.count({ where }),
  ]);
  res.json({
    success: true,
    data: products.map(({ id, name, primaryCategory, subCategory, seoTags, sustainabilityFilters, categoryConfidence, createdAt }) => (
      { id, name, primaryCategory, subCategory, seoTags, sustainabilityFilters, categoryConfidence, createdAt }
    )),
    meta: { total, page, limit },
  });
}));

module.exports = router;
