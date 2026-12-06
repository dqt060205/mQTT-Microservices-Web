const { z } = require('zod');

const stockItemsSchema = z.object({
  items: z
    .array(
      z.object({
        productId: z.string().uuid('productId must be a UUID'),
        quantity: z.number().int().min(1).max(1000),
      }),
    )
    .min(1)
    .max(100),
});

module.exports = { stockItemsSchema };
