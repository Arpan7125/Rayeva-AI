const express = require('express');
const { z } = require('zod');

const { CATEGORIES } = require('../../data/taxonomy');
const { AppError } = require('../../lib/errors');
const { route, parse } = require('../../lib/http');
const { generateProposal } = require('./proposalService');

const router = express.Router();

const proposalRequest = z.object({
  clientName: z.string().trim().min(1, 'Client name is required').max(120),
  industry: z.string().trim().min(1, 'Industry is required').max(120),
  budgetLimit: z.number('Budget must be a number').min(1000, 'Budget must be at least 1000').max(100000000)
    .refine((value) => Number(value.toFixed(2)) === value, 'Budget can have at most two decimals'),
  employees: z.number().int().min(1).max(100000).optional(),
  sustainabilityPriority: z.enum(['Low', 'Medium', 'High']).default('Medium'),
  requirements: z.string().trim().max(1000).default(''),
  preferredCategories: z.array(z.enum(CATEGORIES)).max(CATEGORIES.length).default([]),
  deliveryTimeline: z.string().trim().max(120).default(''),
});

const listQuery = z.object({
  page: z.coerce.number().int().min(1).max(10000).default(1),
  limit: z.coerce.number().int().min(1).max(50).default(10),
});

router.post('/generate', route(async (req, res) => {
  const data = await generateProposal(parse(proposalRequest, req.body), req.ctx);
  res.status(201).json({ success: true, data });
}));

router.get('/', route(async (req, res) => {
  const { page, limit } = parse(listQuery, req.query);
  const proposals = await req.ctx.db.proposal.findMany({
    skip: (page - 1) * limit, take: limit, orderBy: { createdAt: 'desc' },
  });
  res.json({
    success: true,
    data: proposals.map(({ id, clientName, budgetLimit, totalCost, createdAt }) => ({ id, clientName, budgetLimit, totalCost, createdAt })),
  });
}));

router.get('/:id', route(async (req, res) => {
  const proposal = await req.ctx.db.proposal.findUnique({ where: { id: req.params.id } });
  if (!proposal) throw new AppError(404, 'Proposal not found');
  res.json({ success: true, data: proposal });
}));

module.exports = router;
