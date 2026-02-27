/**
 * src/modules/proposal/proposalRoutes.js
 * REST API for Module 2: AI B2B Proposal Generator
 */

const express  = require('express');
const { body } = require('express-validator');
const router   = express.Router();

const { generateProposal } = require('./proposalService');
const { validateRequest }  = require('../../middleware/validateRequest');
const { getPrisma }        = require('../../config/db');

// ── POST /api/proposals/generate ─────────────────────────
router.post(
  '/generate',
  [
    body('clientName').trim().notEmpty().withMessage('Client name required'),
    body('industry').trim().notEmpty().withMessage('Industry required'),
    body('budgetLimit')
      .isFloat({ min: 1000 })
      .withMessage('Budget must be a number >= 1000'),
    body('employees').optional().isInt({ min: 1 }),
    body('sustainabilityPriority')
      .optional()
      .isIn(['Low', 'Medium', 'High'])
      .withMessage('Priority must be Low, Medium, or High'),
    body('requirements').optional().trim(),
    body('preferredCategories').optional().isArray(),
    body('deliveryTimeline').optional().trim(),
  ],
  validateRequest,
  async (req, res) => {
    try {
      const db     = getPrisma();
      const result = await generateProposal(req.body, db);
      res.status(201).json({ success: true, data: result });
    } catch (err) {
      res.status(500).json({ success: false, error: err.message });
    }
  }
);

// ── GET /api/proposals/:id ────────────────────────────────
router.get('/:id', async (req, res) => {
  try {
    const db       = getPrisma();
    const proposal = await db.proposal.findUnique({
      where: { id: req.params.id },
    });
    if (!proposal) return res.status(404).json({ success: false, error: 'Proposal not found' });
    res.json({ success: true, data: proposal });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// ── GET /api/proposals ────────────────────────────────────
router.get('/', async (req, res) => {
  try {
    const db = getPrisma();
    const { page = 1, limit = 10 } = req.query;
    const proposals = await db.proposal.findMany({
      skip:    (parseInt(page) - 1) * parseInt(limit),
      take:    parseInt(limit),
      orderBy: { createdAt: 'desc' },
      select:  { id: true, clientName: true, budgetLimit: true, totalCost: true, createdAt: true },
    });
    res.json({ success: true, data: proposals });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

module.exports = router;
