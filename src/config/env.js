/** Read and check the settings once, at start. */
function wholeNumber(name, value, { min, max, fallback }) {
  if (value === undefined || value === '') return fallback;
  const number = Number(value);
  if (!Number.isInteger(number) || number < min || number > max) {
    throw new Error(`${name} must be a whole number from ${min} to ${max}`);
  }
  return number;
}

function readEnv(env = process.env) {
  const demo = env.DEMO_MODE === 'true';
  const settings = {
    demo,
    port: wholeNumber('PORT', env.PORT, { min: 0, max: 65535, fallback: 3000 }),
    // The API has no sign-in, so outside the demo it only listens on this computer.
    host: env.HOST || (demo ? '0.0.0.0' : '127.0.0.1'),
    trustProxyHops: wholeNumber('TRUST_PROXY_HOPS', env.TRUST_PROXY_HOPS, { min: 0, max: 9, fallback: 0 }),
    requestsPerMinute: wholeNumber('REQUESTS_PER_MINUTE', env.REQUESTS_PER_MINUTE, { min: 1, max: 10000, fallback: 60 }),
    // The public demo never calls Claude, so strangers cannot spend money.
    useClaude: !demo && env.USE_CLAUDE === 'true',
    model: env.AI_MODEL || undefined,
  };
  if (!demo && !env.DATABASE_URL) throw new Error('Set DATABASE_URL, or DEMO_MODE=true to try it without a database.');
  return settings;
}

module.exports = { readEnv };
