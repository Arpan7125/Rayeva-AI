/** Rule-based stand-in for the model, used when no Claude key is set. */
function sampleIntent(message) {
  const text = message.toLowerCase();
  const orderNumber = /\brv-\d{3,6}\b/i.exec(message)?.[0] ?? null;
  const pick = (intent) => ({ intent, orderNumber });

  if (/\b(policy|how (do|does|long|can).*(return|refund))/.test(text)) return pick('return_policy');
  if (/\b(refund|money back|return)\b/.test(text)) return pick('refund_request');
  if (orderNumber || /\b(where|track|status|order|deliver(y|ed)?|shipped)\b/.test(text)) return pick('order_status');
  return pick('other');
}

module.exports = { sampleIntent };
