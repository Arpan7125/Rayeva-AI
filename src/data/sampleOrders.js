/** Made-up orders. The phone numbers are placeholders. */
const { PRODUCTS_BY_ID } = require('./products');

const item = (productId, quantity, sourceDistanceKm) => {
  const { name, filters } = PRODUCTS_BY_ID.get(productId);
  return { productId, name, quantity, sustainabilityFilters: filters, sourceDistanceKm };
};

const SAMPLE_ORDERS = [
  { orderNumber: 'RV-1001', customerId: 'sample-a', customerPhone: '+910000000001', status: 'SHIPPED', totalAmount: 2000, items: [item('KD-01', 2, 140), item('KD-02', 1, 620), item('FB-03', 1, 60)] },
  { orderNumber: 'RV-1002', customerId: 'sample-b', customerPhone: '+910000000002', status: 'DELIVERED', totalAmount: 1980, items: [item('OS-01', 10, 480), item('OS-03', 2, 480)] },
  { orderNumber: 'RV-1003', customerId: 'sample-b', customerPhone: '+910000000002', status: 'PROCESSING', totalAmount: 1430, items: [item('FB-02', 1, 900), item('FB-01', 1, 900)] },
];

module.exports = { SAMPLE_ORDERS };
