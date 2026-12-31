/** Rule-based stand-in for the model, used when Claude is off. */
function sampleIntent(message) {
  const text = message.toLowerCase();

  if (/\b(return(s|ed|ing)?|refund(s|ed)?|money back|cancel)\b/.test(text)) {
    const wantsIt = /\b(want|need|give|would like|please|demand|cancel)\b/.test(text);
    return { intent: wantsIt ? 'refund_request' : 'return_policy' };
  }
  if (/\brv[\s-]*\d|\border #?\d|\bmy (last |latest )?order\b|\b(track(ing)?|status|deliver(y|ed)?|shipped|shipping|shipment|arrives?|package|parcel)\b|\bwhere('s| is) (my|it)\b/.test(text)) {
    return { intent: 'order_status' };
  }
  return { intent: 'other' };
}

module.exports = { sampleIntent };
