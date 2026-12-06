const crypto = require('node:crypto');
const env = require('../config/env');
const { AppError } = require('../lib/errors');

/**
 * Guards service-to-service endpoints under /internal.
 * The gateway never proxies /internal, and callers must also send the shared
 * INTERNAL_API_KEY in the X-Internal-Key header. Without a configured key the
 * internal API is switched off.
 */
function requireInternalKey(req, res, next) {
  const expected = env.internalApiKey;
  if (!expected) {
    return next(new AppError(503, 'Internal API is disabled (INTERNAL_API_KEY is not set)'));
  }
  const supplied = req.get('x-internal-key') || '';
  const a = Buffer.from(supplied);
  const b = Buffer.from(expected);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
    return next(new AppError(401, 'Invalid internal API key'));
  }
  return next();
}

module.exports = { requireInternalKey };
