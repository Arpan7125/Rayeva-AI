/**
 * src/modules/whatsapp/whatsappService.js
 * Module 4: AI WhatsApp Support Bot
 *
 * ARCHITECTURE OUTLINE — fully implementable.
 *
 * Flow:
 *   Incoming WhatsApp message (via Twilio webhook)
 *   → intent classification (AI)
 *   → DB lookup for order data (business logic)
 *   → response generation (AI, grounded in real DB data)
 *   → escalation check (business logic)
 *   → send reply via Twilio API
 *   → log conversation to DB
 */

const { callAI } = require('../../config/ai');
const logger = require('../../config/logger');

// ── Intent classifier ──────────────────────────────────────
const INTENTS = {
  ORDER_STATUS:   'order_status',
  RETURN_POLICY:  'return_policy',
  REFUND_REQUEST: 'refund_request',
  ESCALATION:     'escalation',
  GENERAL:        'general',
};

// Escalation triggers (business logic, not AI)
const ESCALATION_KEYWORDS = ['refund', 'broken', 'damaged', 'wrong item', 'lawsuit', 'angry', 'fraud'];

function detectEscalation(message) {
  const lower = message.toLowerCase();
  const trigger = ESCALATION_KEYWORDS.find(kw => lower.includes(kw));
  return trigger ? { escalate: true, reason: trigger } : { escalate: false };
}

// ── Classify intent with AI ────────────────────────────────
async function classifyIntent(message, db) {
  const { parsed } = await callAI({
    module: 'whatsapp',
    systemPrompt: `You classify customer service messages into intents. 
Return ONLY JSON: { "intent": "<one of: order_status|return_policy|refund_request|general>", "orderNumber": "<if mentioned, else null>", "confidence": 0.95 }`,
    userPrompt: `Message: "${message}"`,
    db,
  });
  return parsed || { intent: INTENTS.GENERAL, orderNumber: null, confidence: 0.5 };
}

// ── Fetch real order data (grounded responses) ─────────────
async function fetchOrderContext(orderNumber, customerPhone, db) {
  if (!orderNumber && !customerPhone) return null;

  const where = {};
  if (orderNumber) where.orderNumber = orderNumber;
  else if (customerPhone) where.customerPhone = customerPhone;

  return db.order.findFirst({ where, orderBy: { createdAt: 'desc' } });
}

// ── Build grounded response ────────────────────────────────
async function generateResponse(intent, order, originalMessage, db) {
  let contextBlock = '';

  if (order) {
    contextBlock = `
Real order data from database (use this, do not fabricate):
- Order #: ${order.orderNumber}
- Status: ${order.status}
- Items: ${JSON.stringify(order.items)}
- Total: ₹${order.totalAmount}
- Placed: ${order.createdAt.toDateString()}`;
  }

  const RETURN_POLICY = `Rayeva's return policy: Items can be returned within 14 days of delivery if unused and in original packaging. Eco-packaging products have a 7-day return window. Refunds processed within 5–7 business days.`;

  const systemPrompt = `You are Priya, a friendly and knowledgeable customer support agent for Rayeva, a sustainable products platform.
Be warm, concise, and helpful. Use Indian English naturally.
${contextBlock ? 'Use the exact order data provided — never fabricate order details.' : ''}
${intent === INTENTS.RETURN_POLICY ? `Return policy: ${RETURN_POLICY}` : ''}
Keep replies under 150 words. End with a helpful follow-up question or action item.`;

  const { rawText } = await callAI({
    module:       'whatsapp',
    systemPrompt,
    userPrompt:   `Customer message: "${originalMessage}"\nIntent: ${intent}`,
    db,
  });

  return rawText.trim();
}

// ── Main handler (called from webhook route) ───────────────
async function handleWhatsAppMessage({ phone, message }, db) {
  logger.info('[WhatsApp] Incoming message', { phone, messagePreview: message.substring(0, 50) });

  // 1. Log inbound message
  await db.whatsAppConversation.create({
    data: { phone, direction: 'inbound', message },
  });

  // 2. Classify intent
  const intentData = await classifyIntent(message, db);
  const intent     = intentData.intent;

  // 3. Check for escalation (business rule, not AI)
  const { escalate, reason } = detectEscalation(message);

  let replyText;

  if (escalate) {
    replyText = `I understand you're having a serious issue and I sincerely apologise. I'm escalating this to our senior support team right away — someone will contact you within 2 hours. Your concern has been logged (ref: ${Date.now()}).`;
    
    // Log escalation
    await db.whatsAppConversation.create({
      data: { phone, direction: 'outbound', message: replyText, intent, escalated: true, escalationReason: reason },
    });

    return { reply: replyText, escalated: true, intent };
  }

  // 4. Fetch real DB data if needed
  const order = await fetchOrderContext(intentData.orderNumber, phone, db);

  // 5. Generate grounded AI response
  replyText = await generateResponse(intent, order, message, db);

  // 6. Log outbound
  await db.whatsAppConversation.create({
    data: { phone, direction: 'outbound', message: replyText, intent, escalated: false },
  });

  logger.info('[WhatsApp] Response sent', { phone, intent });
  return { reply: replyText, escalated: false, intent };
}

module.exports = { handleWhatsAppMessage, INTENTS };
