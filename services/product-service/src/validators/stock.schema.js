const { z } = require('zod');

const stockItemsSchema = z.object({
  orderId: z.string().uuid(),
  items: z
    .array(
      z.object({
        productId: z.string().uuid('productId must be a UUID'),
        quantity: z.number().int().min(1).max(1000),
      }),
    )
    .min(1)
    .max(100),
}).strict();

const releaseStockSchema = stockItemsSchema.extend({ legacy: z.boolean().default(false) });
const confirmStockSchema = stockItemsSchema.pick({ orderId: true });
const adjustStockSchema = z.object({
  delta: z.number().int().min(-1000000).max(1000000).refine((v) => v !== 0),
  expectedStock: z.number().int().min(0).max(2147483647).optional(),
  reason: z.string().trim().min(1).max(300),
}).strict();

module.exports = { stockItemsSchema, releaseStockSchema, confirmStockSchema, adjustStockSchema };
