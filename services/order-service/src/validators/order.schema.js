const { z } = require('zod');

const ORDER_STATUSES = ['PENDING', 'AWAITING_APPROVAL', 'PAID', 'PAYMENT_FAILED', 'APPROVED', 'PROCESSING', 'REJECTED', 'CANCELLED', 'SHIPPED', 'DELIVERED'];

const createOrderSchema = z.object({
  shippingName: z.string().trim().min(1).max(100).default('Đơn hàng demo'),
  shippingPhone: z.string().trim().min(8).max(20).optional().transform((value) => value ?? ''),
  shippingAddress: z.string().trim().min(5).max(255).optional().transform((value) => value ?? ''),
  paymentMethod: z.enum(['ONLINE', 'COD']).optional(),
});

const listOrdersQuerySchema = z.object({
  page: z.coerce.number().int().min(1).max(10000).default(1),
  limit: z.coerce.number().int().min(1).max(50).default(10),
  status: z.enum(ORDER_STATUSES).optional(),
});

// Admin list: same filters plus an optional userId
const adminListOrdersQuerySchema = listOrdersQuerySchema.extend({
  userId: z.string().uuid().optional(),
  search: z.string().trim().regex(/^[a-f\d-]{1,36}$/i).optional(),
  from: z.string().datetime({ offset: true }).optional(),
  to: z.string().datetime({ offset: true }).optional(),
}).refine(({ from, to }) => !from || !to || new Date(from) < new Date(to), { message: 'Invalid date range' });

// Admin status change after payment (PAID -> SHIPPED -> DELIVERED)
const updateStatusSchema = z.object({
  status: z.enum(['APPROVED', 'PROCESSING', 'SHIPPED', 'DELIVERED']),
});

const reportSchema = z.object({
  year: z.coerce.number().int().min(2000).max(2100),
  month: z.coerce.number().int().min(1).max(12),
});
const rejectSchema = z.object({ reason: z.string().trim().min(1).max(500) }).strict();
const checkoutKeySchema = z.string().uuid().optional();

module.exports = {
  createOrderSchema,
  listOrdersQuerySchema,
  adminListOrdersQuerySchema,
  updateStatusSchema,
  reportSchema,
  rejectSchema,
  checkoutKeySchema,
  ORDER_STATUSES,
};
