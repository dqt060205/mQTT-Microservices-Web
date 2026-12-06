const { z } = require('zod');

const ORDER_STATUSES = ['PENDING', 'PAID', 'PAYMENT_FAILED', 'CANCELLED', 'SHIPPED', 'DELIVERED'];

const createOrderSchema = z.object({
  shippingName: z.string().trim().min(1).max(100),
  shippingPhone: z.string().trim().min(8).max(20),
  shippingAddress: z.string().trim().min(5).max(255),
});

const listOrdersQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(50).default(10),
  status: z.enum(ORDER_STATUSES).optional(),
});

// Admin list: same filters plus an optional userId
const adminListOrdersQuerySchema = listOrdersQuerySchema.extend({
  userId: z.string().trim().min(1).max(64).optional(),
});

// Admin status change after payment (PAID -> SHIPPED -> DELIVERED)
const updateStatusSchema = z.object({
  status: z.enum(['SHIPPED', 'DELIVERED']),
});

module.exports = {
  createOrderSchema,
  listOrdersQuerySchema,
  adminListOrdersQuerySchema,
  updateStatusSchema,
  ORDER_STATUSES,
};
