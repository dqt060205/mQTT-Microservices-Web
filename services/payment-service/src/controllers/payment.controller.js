import { ApiError } from '../utils/api-error.js';
import { asyncHandler } from '../utils/async-handler.js';
import {
  validateCreatePayment,
  validateIdempotencyKey,
  validateListQuery,
  validatePaymentId
} from '../validation/payment.validation.js';

export function createPaymentController({ paymentService, cancelOrder }) {
  return {
    // Contract with order-service: POST { orderId, amount } -> { id, status: 'SUCCESS' | 'FAILED', ... }
    // The body is the payment itself (no { success, data } wrapper).
    create: asyncHandler(async (req, res) => {
      const { userId, ...body } = req.body ?? {};
      if (typeof userId !== 'string' || !/^[A-Za-z0-9_-]{1,64}$/.test(userId)) {
        throw new ApiError(400, 'VALIDATION_ERROR', 'Invalid order owner.');
      }
      const input = validateCreatePayment(body);
      const idempotencyKey = validateIdempotencyKey(`order:${input.orderId}`);

      const { payment, created } = await paymentService.createPayment({
        userId,
        ...input,
        idempotencyKey
      });

      res.status(created ? 201 : 200).json(payment);
    }),

    list: asyncHandler(async (req, res) => {
      const query = validateListQuery(req.query);
      const result = await paymentService.listPayments({ user: req.user, ...query });
      res.status(200).json(result);
    }),

    get: asyncHandler(async (req, res) => {
      const id = validatePaymentId(req.params.id);
      const payment = await paymentService.getPayment({ id, user: req.user });
      res.status(200).json(payment);
    }),

    refund: asyncHandler(async (req, res) => {
      const id = validatePaymentId(req.params.id);
      const payment = await paymentService.refundPayment({ id });
      res.status(200).json(payment);
    }),

    refundThroughOrder: asyncHandler(async (req, res) => {
      const id = validatePaymentId(req.params.id);
      const payment = await paymentService.getPayment({ id, user: req.user });
      if (payment.status !== 'REFUNDED') {
        if (payment.status !== 'SUCCESS') throw new ApiError(409, 'PAYMENT_NOT_REFUNDABLE', 'Only successful payments can be refunded.');
        await cancelOrder(payment.orderId, req.get('authorization'));
      }
      const updated = await paymentService.getPayment({ id, user: req.user });
      if (updated.status !== 'REFUNDED') {
        throw new ApiError(409, 'PAYMENT_REQUIRES_RECONCILIATION', 'The payment needs to be reconciled with its order.');
      }
      res.json(updated);
    })
  };
}
