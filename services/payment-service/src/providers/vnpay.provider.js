import { createHmac, randomUUID, timingSafeEqual } from 'node:crypto';
import { isIP } from 'node:net';
import { DEFAULT_VNPAY_PAY_URL } from '../config/payment.config.js';
import { ApiError } from '../utils/api-error.js';

const QUERY_URL = 'https://sandbox.vnpayment.vn/merchant_webapi/api/transaction';
const EXPIRY_MS = 15 * 60_000;
const EXPIRY_GRACE_MS = 2 * 60_000;
const FAILED_STATES = new Set(['02', '08', '11']);
const expiredOutcome = { status: 'FAILED', providerRef: null, failureReason: 'VNPAY_EXPIRED' };
const QUERY_RESPONSE_FIELDS = [
  'ResponseId', 'Command', 'ResponseCode', 'Message', 'TmnCode', 'TxnRef', 'Amount', 'BankCode',
  'PayDate', 'TransactionNo', 'TransactionType', 'TransactionStatus', 'OrderInfo', 'PromotionCode', 'PromotionAmount'
];

function merchantTimestamp(date) {
  return new Date(date.getTime() + 7 * 3_600_000).toISOString().slice(0, 19).replace(/\D/g, '');
}

function encode(value) {
  return encodeURIComponent(value).replace(/[!'()*]/g, (char) => '%' + char.charCodeAt(0).toString(16).toUpperCase())
    .replace(/%20/g, '+');
}

function canonicalQuery(values) {
  return Object.keys(values).sort().map((key) => `${encode(key)}=${encode(values[key])}`).join('&');
}

function amountInMinorUnits(amount) {
  return String(Math.round(Number(amount) * 100));
}

function txnRef(id) {
  return id.replace(/-/g, '');
}

function toPaymentId(value) {
  const parts = /^([\da-f]{8})([\da-f]{4})([\da-f]{4})([\da-f]{4})([\da-f]{12})$/i.exec(value ?? '');
  return parts?.slice(1).join('-').toLowerCase();
}

function readOutcome(values, isQuery = false) {
  if (values.vnp_ResponseCode === '00' && values.vnp_TransactionStatus === '00' &&
      /^\d{1,15}$/.test(values.vnp_TransactionNo ?? '') && Number(values.vnp_TransactionNo) > 0) {
    return { status: 'SUCCESS', providerRef: String(values.vnp_TransactionNo), failureReason: null };
  }
  // QueryDR 00 reports a successful lookup, while IPN reports the payment result.
  if (values.vnp_TransactionStatus === '08') return expiredOutcome;
  if (FAILED_STATES.has(values.vnp_TransactionStatus) ||
      (!isQuery && ['24', '51', '65'].includes(values.vnp_ResponseCode) && values.vnp_TransactionStatus !== '00')) {
    return { status: 'FAILED', providerRef: null, failureReason: 'VNPAY_' + values.vnp_TransactionStatus };
  }
  return null;
}

export function createVnpayProvider(config, { now = () => new Date(), request = fetch } = {}) {
  const hmac = (data) => createHmac('sha512', config.secret).update(data).digest('hex');
  function matchesSignature(data, signature) {
    return typeof signature === 'string' && /^[a-f0-9]{128}$/i.test(signature) &&
      timingSafeEqual(Buffer.from(hmac(data), 'hex'), Buffer.from(signature, 'hex'));
  }

  function charge({ id, amount, clientIp, createdAt }) {
    if (!Number.isSafeInteger(amount) || amount < 1000 || amount > 999_999_999) {
      throw new ApiError(400, 'VNPAY_AMOUNT_INVALID', 'VNPAY Sandbox yêu cầu số tiền VND nguyên từ 1.000 đến 999.999.999.');
    }
    const expiresAt = new Date(createdAt.getTime() + EXPIRY_MS);
    const values = {
      vnp_Version: '2.1.0',
      vnp_Command: 'pay',
      vnp_TmnCode: config.tmnCode,
      vnp_Amount: amountInMinorUnits(amount),
      vnp_CurrCode: 'VND',
      vnp_TxnRef: txnRef(id),
      vnp_OrderInfo: 'Thanh toan don hang ' + txnRef(id),
      vnp_OrderType: 'other',
      vnp_Locale: 'vn',
      vnp_ReturnUrl: config.returnUrl,
      vnp_IpAddr: typeof clientIp === 'string' && isIP(clientIp) ? clientIp : config.serverIp,
      vnp_CreateDate: merchantTimestamp(createdAt),
      vnp_ExpireDate: merchantTimestamp(expiresAt)
    };
    const query = canonicalQuery(values);
    const paymentUrl = (config.paymentUrl ?? DEFAULT_VNPAY_PAY_URL) + '?' + query + '&vnp_SecureHash=' + hmac(query);
    return { status: 'PENDING', paymentUrl, expiresAt };
  }

  function verifyCallback(query) {
    const { vnp_SecureHash, vnp_SecureHashType, ...values } = query;
    if (Object.entries(values).some(([key, value]) => !/^vnp_[A-Za-z0-9]+$/.test(key) || typeof value !== 'string') ||
        !matchesSignature(canonicalQuery(values), vnp_SecureHash) || values.vnp_TmnCode !== config.tmnCode) return null;
    const id = toPaymentId(values.vnp_TxnRef);
    if (!id || !/^\d{1,12}$/.test(values.vnp_Amount ?? '') ||
        !/^\d{2}$/.test(values.vnp_ResponseCode ?? '') || !/^\d{2}$/.test(values.vnp_TransactionStatus ?? '')) return null;
    return { id, amount: Number(values.vnp_Amount), outcome: readOutcome(values) };
  }

  async function lookup(payment) {
    const fields = {
      vnp_RequestId: txnRef(randomUUID()),
      vnp_Version: '2.1.0',
      vnp_Command: 'querydr',
      vnp_TmnCode: config.tmnCode,
      vnp_TxnRef: txnRef(payment.id),
      vnp_TransactionDate: merchantTimestamp(payment.createdAt),
      vnp_CreateDate: merchantTimestamp(now()),
      vnp_IpAddr: config.serverIp,
      vnp_OrderInfo: 'Kiem tra giao dich ' + txnRef(payment.id)
    };
    const response = await request(QUERY_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ...fields, vnp_SecureHash: hmac(Object.values(fields).join('|')) }),
      signal: AbortSignal.timeout(5000),
      redirect: 'error'
    });
    if (!response.ok) return null;
    const values = await response.json();
    const signedData = QUERY_RESPONSE_FIELDS.map((name) => values[`vnp_${name}`] ?? '').join('|');
    if (!matchesSignature(signedData, values.vnp_SecureHash) ||
        values.vnp_Command !== 'querydr' ||
        values.vnp_TmnCode !== config.tmnCode || values.vnp_TxnRef !== fields.vnp_TxnRef) return null;
    if (values.vnp_ResponseCode === '91' && payment.expiresAt &&
        now().getTime() >= payment.expiresAt.getTime() + EXPIRY_GRACE_MS) {
      return expiredOutcome;
    }
    if (values.vnp_ResponseCode !== '00' ||
        String(values.vnp_TransactionType).padStart(2, '0') !== '01' ||
        Number(values.vnp_Amount) !== Number(amountInMinorUnits(payment.amount))) return null;
    return readOutcome({ ...values, vnp_TransactionStatus: String(values.vnp_TransactionStatus).padStart(2, '0') }, true);
  }

  return { name: 'vnpay-sandbox', frontend: config.frontend, charge, verifyCallback, lookup };
}
