/** One private in-memory database per demo visitor, forgotten when idle. */
const { createMemoryDb } = require('./memoryDb');

const IDLE_MS = 30 * 60 * 1000;
const MAX_VISITORS = 200;
const MAX_PER_ADDRESS = 5;
const VISITOR_ID = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;

function createVisitors({ now = Date.now } = {}) {
  const visitors = new Map(); // oldest use first

  function dropOldest(filter = () => true) {
    for (const [id, visitor] of visitors) {
      if (filter(visitor)) { visitors.delete(id); return; }
    }
  }

  return {
    isValidId: (id) => VISITOR_ID.test(id ?? ''),
    get(id, address) {
      const time = now();
      for (const [key, visitor] of visitors) {
        if (time - visitor.lastUsed <= IDLE_MS) break;
        visitors.delete(key);
      }
      let visitor = visitors.get(id);
      if (visitor) visitors.delete(id);
      else {
        const same = (other) => other.address === address;
        if ([...visitors.values()].filter(same).length >= MAX_PER_ADDRESS) dropOldest(same);
        if (visitors.size >= MAX_VISITORS) dropOldest();
        visitor = { db: createMemoryDb(), address };
      }
      visitor.lastUsed = time;
      visitors.set(id, visitor);
      return visitor.db;
    },
    get size() { return visitors.size; },
  };
}

module.exports = { createVisitors, MAX_VISITORS, MAX_PER_ADDRESS, IDLE_MS };
