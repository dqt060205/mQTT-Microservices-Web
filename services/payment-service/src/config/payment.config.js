import { isIP } from 'node:net';

export const DEFAULT_VNPAY_PAY_URL = 'https://sandbox.vnpayment.vn/paymentv2/vpcpay.html';
const sandboxPayUrls = new Set([
  DEFAULT_VNPAY_PAY_URL,
  'https://sandbox.vnpaytest.vn/paymentv2/vpcpay.html'
]);

function readNumber(env, name, fallback, { min, max }) {
  const raw = env[name];

  if (raw === undefined || raw === null || String(raw).trim() === '') {
    return fallback;
  }

  const value = Number(raw);

  if (!Number.isFinite(value) || value < min || value > max) {
    throw new Error(name + ' must be a number between ' + min + ' and ' + max + '.');
  }

  return value;
}

function readUrl(env, name, allowLocal = false) {
  const url = new URL(env[name]);
  const local = allowLocal && url.protocol === 'http:' && ['localhost', '127.0.0.1'].includes(url.hostname);
  if ((!local && url.protocol !== 'https:') || url.username || url.password || url.search || url.hash) {
    throw new Error(name + ' must be a plain HTTPS URL.');
  }
  return url;
}

export function loadPaymentConfig(env = process.env) {
  const mode = env.PAYMENT_PROVIDER || 'demo';
  if (!['demo', 'vnpay-sandbox'].includes(mode)) throw new Error('Unknown PAYMENT_PROVIDER.');

  let sandbox;
  if (mode === 'vnpay-sandbox') {
    const tmnCode = env.VNPAY_TMN_CODE?.trim();
    const secret = env.VNPAY_HASH_SECRET?.trim();
    const serverIp = env.VNPAY_SERVER_IP || '127.0.0.1';
    const paymentUrl = env.VNPAY_PAY_URL?.trim() || DEFAULT_VNPAY_PAY_URL;
    if (!sandboxPayUrls.has(paymentUrl)) throw new Error('VNPAY_PAY_URL must be an approved VNPAY Sandbox payment URL.');
    if (!/^[a-z0-9]{8}$/i.test(tmnCode ?? '') || !secret || !isIP(serverIp)) {
      throw new Error('VNPAY Sandbox requires VNPAY_TMN_CODE, VNPAY_HASH_SECRET and a valid VNPAY_SERVER_IP.');
    }
    const frontend = readUrl(env, 'VNPAY_FRONTEND_URL', true);
    const returnUrl = readUrl(env, 'VNPAY_RETURN_URL', frontend.protocol === 'http:');
    if (returnUrl.pathname !== '/api/payments/vnpay/return' || frontend.pathname !== '/') {
      throw new Error('Set VNPAY_RETURN_URL to the Gateway callback and VNPAY_FRONTEND_URL to the frontend origin.');
    }
    sandbox = { tmnCode, secret, paymentUrl, returnUrl: returnUrl.href, frontend: frontend.origin, serverIp };
  }

  return {
    sandbox,
    demoDelayMs: readNumber(env, 'PAYMENT_DEMO_DELAY_MS', 300, { min: 0, max: 10000 }),
    demoFailRate: readNumber(env, 'PAYMENT_DEMO_FAIL_RATE', 0, { min: 0, max: 1 }),
    demoMaxAmount: readNumber(env, 'PAYMENT_DEMO_MAX_AMOUNT', null, {
      min: 0.01,
      max: 9999999999.99
    })
  };
}
