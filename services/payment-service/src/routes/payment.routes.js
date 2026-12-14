import { Router } from 'express';

export function createPaymentRouter({ controller, auth }) {
  const router = Router();

  router.get('/', auth.authenticate, controller.list);
  router.get('/:id', auth.authenticate, controller.get);
  router.post('/:id/refund', auth.requireAdmin, controller.refundThroughOrder);

  return router;
}
