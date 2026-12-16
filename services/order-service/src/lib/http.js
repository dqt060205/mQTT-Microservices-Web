const env = require('../config/env');
const { AppError } = require('./errors');

/**
 * Small fetch wrapper for service-to-service calls.
 * Forwards the caller's JWT so downstream services can authenticate the user,
 * or sends the shared internal key for /internal service-to-service endpoints.
 * Errors carry `upstreamStatus` so callers can react to e.g. a 404.
 */
async function request(baseUrl, path, { method = 'GET', token, internal = false, body } = {}) {
  let res;
  try {
    res = await fetch(`${baseUrl}${path}`, {
      method,
      headers: {
        'Content-Type': 'application/json',
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
        ...(internal ? { 'X-Internal-Key': env.internalApiKey } : {}),
        ...(process.env.RENDER_SERVICE_KEY ? { 'X-Service-Key': process.env.RENDER_SERVICE_KEY } : {}),
      },
      body: body === undefined ? undefined : JSON.stringify(body),
      signal: AbortSignal.timeout(env.requestTimeoutMs),
      redirect: 'error',
    });
  } catch {
    throw new AppError(503, 'Upstream service temporarily unavailable');
  }

  const data = await res.json().catch(() => null);
  if (!res.ok) {
    const err = new AppError(
      res.status >= 500 ? 502 : res.status,
      data?.message || `Upstream request failed (${res.status})`,
    );
    err.upstreamStatus = res.status;
    throw err;
  }
  return data;
}

module.exports = { request };
