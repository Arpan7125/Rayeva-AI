/**
 * Sample product catalogue. The names and prices (INR) are made up.
 * Proposals can only use these products, and always at these prices.
 */
const PRODUCTS = [
  { id: 'KD-01', name: 'Bamboo cutlery travel set', category: 'Kitchen & Dining', price: 450, filters: ['plastic-free', 'biodegradable'] },
  { id: 'KD-02', name: 'Steel lunch box', category: 'Kitchen & Dining', price: 780, filters: ['plastic-free', 'zero-waste'] },
  { id: 'KD-03', name: 'Glass water bottle, 750 ml', category: 'Kitchen & Dining', price: 520, filters: ['plastic-free'] },
  { id: 'KD-04', name: 'Areca leaf plates, pack of 25', category: 'Kitchen & Dining', price: 260, filters: ['compostable', 'plastic-free', 'locally-sourced'] },
  { id: 'KD-05', name: 'Ceramic coffee mug', category: 'Kitchen & Dining', price: 340, filters: ['plastic-free'] },
  { id: 'OS-01', name: 'Recycled paper notebook, A5', category: 'Office & Stationery', price: 120, filters: ['recycled-material'] },
  { id: 'OS-02', name: 'Plantable seed pen, pack of 5', category: 'Office & Stationery', price: 95, filters: ['plastic-free', 'biodegradable'] },
  { id: 'OS-03', name: 'Recycled copier paper, 500 sheets', category: 'Office & Stationery', price: 390, filters: ['recycled-material'] },
  { id: 'OS-04', name: 'Cork desk organiser', category: 'Office & Stationery', price: 640, filters: ['plastic-free', 'biodegradable'] },
  { id: 'AA-01', name: 'Organic cotton tote bag', category: 'Apparel & Accessories', price: 210, filters: ['organic', 'plastic-free'] },
  { id: 'AA-02', name: 'Organic cotton T-shirt', category: 'Apparel & Accessories', price: 560, filters: ['organic', 'fair-trade'] },
  { id: 'AA-03', name: 'Upcycled denim pouch', category: 'Apparel & Accessories', price: 180, filters: ['upcycled'] },
  { id: 'CH-01', name: 'Compostable bin liners, roll of 30', category: 'Cleaning & Hygiene', price: 230, filters: ['compostable'] },
  { id: 'CH-02', name: 'Plant-based floor cleaner, 5 L', category: 'Cleaning & Hygiene', price: 690, filters: ['vegan', 'biodegradable'] },
  { id: 'CH-03', name: 'Coconut fibre scrubber, pack of 4', category: 'Cleaning & Hygiene', price: 150, filters: ['plastic-free', 'compostable'] },
  { id: 'FB-01', name: 'Organic green tea, 100 bags', category: 'Food & Beverages', price: 480, filters: ['organic'] },
  { id: 'FB-02', name: 'Fair-trade filter coffee, 1 kg', category: 'Food & Beverages', price: 950, filters: ['fair-trade'] },
  { id: 'FB-03', name: 'Millet snack box', category: 'Food & Beverages', price: 320, filters: ['vegan', 'locally-sourced'] },
  { id: 'PC-01', name: 'Bamboo toothbrush, pack of 4', category: 'Personal Care & Beauty', price: 240, filters: ['plastic-free', 'vegan'] },
  { id: 'PC-02', name: 'Handmade soap bar', category: 'Personal Care & Beauty', price: 130, filters: ['vegan', 'cruelty-free', 'plastic-free'] },
  { id: 'HL-01', name: 'Jute floor mat', category: 'Home & Living', price: 720, filters: ['biodegradable', 'locally-sourced'] },
  { id: 'HL-02', name: 'Soy wax candle', category: 'Home & Living', price: 350, filters: ['vegan'] },
  { id: 'GO-01', name: 'Desk plant in a coir pot', category: 'Garden & Outdoor', price: 290, filters: ['plastic-free', 'compostable'] },
  { id: 'WH-01', name: 'Cork yoga mat', category: 'Wellness & Health', price: 1650, filters: ['plastic-free', 'biodegradable'] },
];

const PRODUCTS_BY_ID = new Map(PRODUCTS.map((product) => [product.id, product]));

module.exports = { PRODUCTS, PRODUCTS_BY_ID };
