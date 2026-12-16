const {
  createOrderSchema,
  listOrdersQuerySchema,
  adminListOrdersQuerySchema,
  updateStatusSchema,
  reportSchema,
  rejectSchema,
  checkoutKeySchema,
} = require('../validators/order.schema');
const { toOrderDTO } = require('../utils/serialize');
const { z } = require('zod');
const { isIP } = require('node:net');

const idSchema = z.string().uuid();

const asyncHandler = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);

function createOrderController(orderService) {
  return {
    create: asyncHandler(async (req, res) => {
      const { paymentMethod, ...shipping } = createOrderSchema.parse(req.body ?? {});
      const clientIp = req.get('x-checkout-client-ip');
      const order = await orderService.createOrder({
        userId: req.user.id,
        token: req.token,
        paymentMethod,
        shipping,
        checkoutKey: checkoutKeySchema.parse(req.get('idempotency-key')),
        ...(clientIp && isIP(clientIp) ? { clientIp } : {}),
      });
      res.status(201).json(toOrderDTO(order));
    }),

    list: asyncHandler(async (req, res) => {
      const query = listOrdersQuerySchema.parse(req.query);
      const result = await orderService.listOrders({ userId: req.user.id, ...query });
      res.json({ data: result.data.map(toOrderDTO), pagination: result.pagination });
    }),

    // Admin: every user's orders, optional ?userId=&status=
    listAll: asyncHandler(async (req, res) => {
      const query = adminListOrdersQuerySchema.parse(req.query);
      const result = await orderService.listOrders(query);
      res.json({ data: result.data.map(toOrderDTO), pagination: result.pagination });
    }),

    updateStatus: asyncHandler(async (req, res) => {
      const { status } = updateStatusSchema.parse(req.body);
      const order = await orderService.updateStatus({ id: idSchema.parse(req.params.id), status, userId: req.user.id });
      res.json(toOrderDTO(order));
    }),

    getOne: asyncHandler(async (req, res) => {
      const order = await orderService.getOrder({
        id: idSchema.parse(req.params.id),
        userId: req.user.id,
        role: req.user.role,
      });
      res.json(toOrderDTO(order));
    }),

    cancel: asyncHandler(async (req, res) => {
      const order = await orderService.cancelOrder({
        id: idSchema.parse(req.params.id),
        userId: req.user.id,
        role: req.user.role,
      });
      res.json(toOrderDTO(order));
    }),

    reject: asyncHandler(async (req, res) => {
      const order = await orderService.cancelOrder({
        id: idSchema.parse(req.params.id),
        userId: req.user.id,
        role: req.user.role,
        reason: rejectSchema.parse(req.body).reason,
        reject: true,
      });
      res.json(toOrderDTO(order));
    }),

    report: asyncHandler(async (req, res) => {
      res.json(await orderService.revenueReport(reportSchema.parse(req.query)));
    }),
  };
}

module.exports = { createOrderController };
