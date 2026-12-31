const express = require('express');
const { z } = require('zod');

const { route, parse } = require('../../lib/http');
const { handleMessage } = require('./supportService');

const router = express.Router();

const messageRequest = z.object({
  phone: z.string().trim().regex(/^\+\d{8,15}$/, 'Phone must look like +911234567890'),
  message: z.string().trim().min(1, 'Message is required').max(500),
});

router.post('/message', route(async (req, res) => {
  res.json({ success: true, data: await handleMessage(parse(messageRequest, req.body), req.ctx) });
}));

module.exports = router;
