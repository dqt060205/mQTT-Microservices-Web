const { z } = require('zod');
const { slugify } = require('../utils/slug');
const { imageJpegSchema } = require('../utils/product-image');

const httpUrlSchema = z
  .string()
  .trim()
  .max(2048)
  .url('Invalid image URL')
  .refine((value) => /^https?:\/\//i.test(value), {
    message: 'Image URL must use http or https protocol',
  })
  .optional()
  .nullable()
  .or(z.literal(''));

const decimalInput = z.union([z.number(), z.string().trim().regex(/^\d+(?:\.\d{1,2})?$/).transform(Number)]);
const priceSchema = decimalInput.pipe(z.number().positive().max(9999999999.99))
  .refine((value) => Number(value.toFixed(2)) === value, 'Price can have at most two decimal places');

const createProductSchema = z
  .object({
    name: z.string().trim().min(1, 'Product name is required').max(180),
    slug: z.string().trim().min(1).max(200).optional(),
    sku: z.string().trim().min(1, 'SKU is required').max(80).transform((v) => v.toUpperCase()),
    description: z.string().trim().max(5000).optional().nullable(),
    price: priceSchema,
    stock: decimalInput.pipe(z.number().int().min(0).max(2147483647)).default(0),
    imageUrl: httpUrlSchema,
    imageJpeg: imageJpegSchema,
    categoryId: z.string().uuid('Invalid category ID').optional().nullable(),
  })
  .transform((data) => ({
    ...data,
    slug: data.slug || slugify(data.name),
    imageUrl: data.imageUrl || null,
    categoryId: data.categoryId || null,
  }));

const updateProductSchema = z
  .object({
    name: z.string().trim().min(1).max(180).optional(),
    slug: z.string().trim().min(1).max(200).optional(),
    sku: z.string().trim().min(1).max(80).transform((v) => v.toUpperCase()).optional(),
    description: z.string().trim().max(5000).optional().nullable(),
    price: priceSchema.optional(),
    isActive: z.boolean().optional(),
    lowStockThreshold: z.number().int().min(0).max(1000000).optional(),
    imageUrl: httpUrlSchema,
    imageJpeg: imageJpegSchema,
    categoryId: z.string().uuid('Invalid category ID').optional().nullable(),
  })
  .refine((data) => Object.keys(data).length > 0, {
    message: 'At least one field must be provided for update',
  })
  .transform((data) => {
    const result = { ...data };
    if (result.imageUrl === '') result.imageUrl = null;
    return result;
  });

const listProductsQuerySchema = z.object({
  page: z.coerce.number().int().min(1).max(10000).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
  search: z.string().trim().max(160).optional(),
  category: z.string().trim().max(140).optional(),
  stockStatus: z.enum(['out', 'low', 'available']).optional(),
  minPrice: z.coerce.number().min(0).optional(),
  maxPrice: z.coerce.number().min(0).optional(),
  inStock: z
    .enum(['true', 'false'])
    .transform((v) => v === 'true')
    .optional(),
  sortBy: z.enum(['createdAt', 'name', 'price', 'stock']).default('createdAt'),
  sortOrder: z.enum(['asc', 'desc']).default('desc'),
});

module.exports = {
  createProductSchema,
  updateProductSchema,
  listProductsQuerySchema,
};

