const { Router } = require('express');
const { authenticate, requireAdmin } = require('../middlewares/auth');
const { createOrderController } = require('../controllers/order.controller');

function createOrderRouter(orderService) {
  const router = Router();
  const ctrl = createOrderController(orderService);

  router.use(authenticate);
  router.post('/', ctrl.create);
  router.get('/', ctrl.list);
  router.get('/all', requireAdmin, ctrl.listAll); // before /:id
  router.get('/report', requireAdmin, ctrl.report);
  router.get('/:id', ctrl.getOne);
  router.patch('/:id/cancel', ctrl.cancel);
  router.patch('/:id/reject', requireAdmin, ctrl.reject);
  router.patch('/:id/status', requireAdmin, ctrl.updateStatus);

  return router;
}

module.exports = { createOrderRouter };
