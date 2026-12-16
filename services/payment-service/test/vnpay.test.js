import test from 'node:test';
import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';
import jwt from 'jsonwebtoken';
import { buildApp } from '../src/app.js';
import { loadPaymentConfig } from '../src/config/payment.config.js';
import { createVnpayProvider } from '../src/providers/vnpay.provider.js';
import { createPaymentService } from '../src/services/payment.service.js';
import { createFakePrisma } from './helpers/fake-prisma.js';

const sandbox = {
  tmnCode: 'TESTTMN1',
  secret: 'fixture-only',
  returnUrl: 'https://gateway.example/api/payments/vnpay/return',
  frontend: 'https://shop.example',
  serverIp: '127.0.0.1'
};
const input = { userId: 'owner-1', orderId: 'order-sandbox', amount: 15000 };
const digest = (value) => createHmac('sha512', sandbox.secret).update(value).digest('hex');

function signedCallback(fields) {
  const query = new URLSearchParams(Object.entries(fields).sort());
  query.set('vnp_SecureHash', digest(query.toString()));
  return query;
}

const testPayUrl = 'https://sandbox.vnpaytest.vn/paymentv2/vpcpay.html';
const sandboxEnv = {
  PAYMENT_PROVIDER: 'vnpay-sandbox',
  VNPAY_TMN_CODE: sandbox.tmnCode,
  VNPAY_HASH_SECRET: sandbox.secret,
  VNPAY_RETURN_URL: sandbox.returnUrl,
  VNPAY_FRONTEND_URL: sandbox.frontend
};

test('Sandbox accepts the merchant payment URL and rejects URLs outside the allowlist', () => {
  assert.equal(loadPaymentConfig(sandboxEnv).sandbox.paymentUrl, 'https://sandbox.vnpayment.vn/paymentv2/vpcpay.html');
  assert.equal(loadPaymentConfig({ ...sandboxEnv, VNPAY_PAY_URL: testPayUrl }).sandbox.paymentUrl, testPayUrl);
  for (const value of ['https://example.com/paymentv2/vpcpay.html', testPayUrl + '?vnp_Amount=1']) {
    assert.throws(() => loadPaymentConfig({ ...sandboxEnv, VNPAY_PAY_URL: value }), /VNPAY_PAY_URL/);
  }
});

test('an HTTP loopback return is only permitted for a local HTTP frontend', () => {
  const returnUrl = 'http://localhost:8080/api/payments/vnpay/return';
  assert.equal(loadPaymentConfig({ ...sandboxEnv, VNPAY_RETURN_URL: returnUrl, VNPAY_FRONTEND_URL: 'http://localhost:8081' }).sandbox.returnUrl, returnUrl);
  assert.throws(() => loadPaymentConfig({ ...sandboxEnv, VNPAY_RETURN_URL: returnUrl }), /VNPAY_RETURN_URL/);
});

test('Sandbox issues a pending URL, verifies IPN and keeps browser return read-only', async (t) => {
  const prisma = createFakePrisma();
  const jwtSecret = 'fixture-user-jwt-secret';
  const app = buildApp({
    prisma,
    jwtSecret,
    config: loadPaymentConfig({ ...sandboxEnv, VNPAY_PAY_URL: testPayUrl }),
    internalApiKey: 'fixture-internal'
  });
  const server = await new Promise((resolve) => {
    const listener = app.listen(0, '127.0.0.1', () => resolve(listener));
  });
  t.after(() => new Promise((resolve) => server.close(resolve)));
  const base = 'http://127.0.0.1:' + server.address().port;
  const create = () => fetch(base + '/internal/payments', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'X-Internal-Key': 'fixture-internal' },
    body: JSON.stringify(input)
  });

  const first = await create();
  assert.equal(first.status, 201);
  const result = await first.json();
  assert.equal(result.status, 'PENDING');
  const url = new URL(result.paymentUrl);
  const signature = url.searchParams.get('vnp_SecureHash');
  url.searchParams.delete('vnp_SecureHash');
  assert.equal(url.origin + url.pathname, testPayUrl);
  assert.equal(url.searchParams.get('vnp_Amount'), '1500000');
  assert.equal(signature, digest(url.searchParams.toString()));
  assert.equal((await (await create()).json()).paymentUrl, result.paymentUrl);

  const fields = {
    vnp_Amount: '1500000',
    vnp_TmnCode: sandbox.tmnCode,
    vnp_TxnRef: url.searchParams.get('vnp_TxnRef'),
    vnp_ResponseCode: '00',
    vnp_TransactionStatus: '00',
    vnp_TransactionNo: '900001'
  };
  const callback = signedCallback(fields);
  const returned = await fetch(base + '/api/payments/vnpay/return?' + callback, { redirect: 'manual' });
  assert.equal(returned.status, 303);
  assert.equal(returned.headers.get('location'), sandbox.frontend + '/orders/' + input.orderId);
  assert.equal(prisma.rows[0].status, 'PENDING');

  const sendIpn = async (query) => (await (await fetch(base + '/api/payments/vnpay/ipn?' + query)).json()).RspCode;
  assert.equal(await sendIpn(callback + '&vnp_Amount=7'), '97');
  assert.equal(await sendIpn(signedCallback({ ...fields, vnp_Amount: '1499900' })), '04');
  assert.equal(prisma.rows[0].status, 'PENDING');
  assert.equal(await sendIpn(callback), '00');
  assert.equal(await sendIpn(callback), '02');
  const confirmed = await (await create()).json();
  assert.equal(confirmed.status, 'SUCCESS');
  assert.equal(confirmed.paymentUrl, undefined);
  assert.equal(prisma.rows.length, 1);

  const foreignUser = jwt.sign({ sub: 'other', role: 'USER' }, jwtSecret);
  const read = await fetch(base + '/api/payments/' + result.id, { headers: { Authorization: 'Bearer ' + foreignUser } });
  assert.equal(read.status, 404);
});

test('QueryDR accepts a matching signed result when IPN is delayed', async () => {
  const prisma = createFakePrisma();
  let lookups = 0;
  const provider = createVnpayProvider(loadPaymentConfig({ ...sandboxEnv, VNPAY_PAY_URL: testPayUrl }).sandbox, {
    request: async (url, { body }) => {
      assert.equal(url, 'https://sandbox.vnpayment.vn/merchant_webapi/api/transaction');
      lookups++;
      const { vnp_TxnRef } = JSON.parse(body);
      const values = {
        vnp_ResponseId: 'r1', vnp_Command: 'querydr', vnp_ResponseCode: '00', vnp_Message: 'success',
        vnp_TmnCode: sandbox.tmnCode, vnp_TxnRef, vnp_Amount: '1500000', vnp_BankCode: 'TEST',
        vnp_PayDate: '20261216100701', vnp_TransactionNo: '900002', vnp_TransactionType: '01',
        vnp_TransactionStatus: '00', vnp_OrderInfo: 'fixture', vnp_PromotionCode: '', vnp_PromotionAmount: ''
      };
      return Response.json({ ...values, vnp_SecureHash: digest(Object.values(values).join('|')) });
    }
  });
  const service = createPaymentService({ prisma, provider });
  const body = { ...input, idempotencyKey: 'order:sandbox-query' };
  assert.equal((await service.createPayment(body)).payment.status, 'PENDING');
  assert.equal((await service.createPayment(body)).payment.status, 'PENDING');
  assert.equal(lookups, 0);
  prisma.rows[0].updatedAt = new Date(Date.now() - 61_000);
  assert.equal((await service.createPayment(body)).payment.status, 'SUCCESS');
  assert.equal(lookups, 1);
});

test('expires an unrecorded payment only after the grace period and a signed matching lookup', async () => {
  const expiresAt = new Date('2026-12-16T03:15:00Z');
  const payment = { id: '1a0a78ba-bdc1-4d53-915a-934df18f591b', amount: 15000, createdAt: new Date('2026-12-16T03:00:00Z'), expiresAt };
  let clock = expiresAt;
  let signResponse = true;
  const provider = createVnpayProvider(sandbox, {
    now: () => clock,
    request: async (_url, { body }) => {
      const { vnp_TxnRef } = JSON.parse(body);
      const response = {
        vnp_ResponseId: 'fixture', vnp_Command: 'querydr', vnp_ResponseCode: '91',
        vnp_Message: 'Not found', vnp_TmnCode: sandbox.tmnCode, vnp_TxnRef,
      };
      const hash = digest([...Object.values(response), ...Array(9).fill('')].join('|'));
      return Response.json({ ...response, vnp_SecureHash: signResponse ? hash : 'invalid' });
    }
  });
  assert.equal(await provider.lookup(payment), null);
  clock = new Date(expiresAt.getTime() + 120_000);
  signResponse = false;
  assert.equal(await provider.lookup(payment), null);
  signResponse = true;
  assert.deepEqual(await provider.lookup(payment), {
    status: 'FAILED', providerRef: null, failureReason: 'VNPAY_EXPIRED',
  });
});
