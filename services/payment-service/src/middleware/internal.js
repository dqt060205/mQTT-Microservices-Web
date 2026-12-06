import { timingSafeEqual } from 'node:crypto';
import { ApiError } from '../utils/api-error.js';

/**
 * Guards service-to-service endpoints under /internal (the gateway never routes them).
 * Callers must send the shared INTERNAL_API_KEY in the X-Internal-Key header.
 * With no key configured the internal API is switched off.
 */
export function createInternalAuth({ internalApiKey }) {
  return function requireInternalKey(req, _res, next) {
    if (!internalApiKey) {
      next(new ApiError(503, 'INTERNAL_API_DISABLED', 'Internal API is disabled (INTERNAL_API_KEY is not set).'));
      return;
    }

    const supplied = Buffer.from(req.get('x-internal-key') ?? '');
    const expected = Buffer.from(internalApiKey);

    if (supplied.length !== expected.length || !timingSafeEqual(supplied, expected)) {
      next(new ApiError(401, 'INVALID_INTERNAL_KEY', 'Invalid internal API key.'));
      return;
    }

    next();
  };
}
