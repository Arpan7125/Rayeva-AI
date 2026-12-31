const express = require('express');

const { AppError } = require('../../lib/errors');
const { route } = require('../../lib/http');
const { reportImpact } = require('./impactService');

const router = express.Router();

router.get('/orders', route(async (req, res) => {
  const orders = await req.ctx.db.order.findMany({ take: 20, orderBy: { orderNumber: 'asc' } });
  res.json({ success: true, data: orders.map(({ orderNumber, status, items }) => ({ orderNumber, status, items })) });
}));

router.post('/:orderNumber', route(async (req, res) => {
  const order = await req.ctx.db.order.findUnique({ where: { orderNumber: req.params.orderNumber } });
  if (!order) throw new AppError(404, 'Order not found');
  res.json({ success: true, data: await reportImpact(order, req.ctx) });
}));

module.exports = router;
