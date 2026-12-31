require('dotenv').config({ quiet: true });
const { createDb } = require('../src/config/db');
const { SAMPLE_ORDERS } = require('../src/data/sampleOrders');

async function main() {
  const db = createDb();
  try {
    for (const order of SAMPLE_ORDERS) {
      await db.order.upsert({ where: { orderNumber: order.orderNumber }, update: {}, create: order });
    }
  } finally {
    await db.$disconnect();
  }
}
main().catch((error) => { console.error(error.message); process.exitCode = 1; });
