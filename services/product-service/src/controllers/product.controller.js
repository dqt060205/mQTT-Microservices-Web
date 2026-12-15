const {
  listProductsQuerySchema,
  createProductSchema,
  updateProductSchema,
} = require('../validators/product.schema');
const { toProductDTO } = require('../utils/serialize');
const { adjustStockSchema } = require('../validators/stock.schema');
const { z } = require('zod');

const idSchema = z.string().uuid();

const asyncHandler = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);

function createProductController(productService) {
  const list = (admin) => asyncHandler(async (req, res) => {
    const filters = listProductsQuerySchema.parse(req.query);
    const result = await productService.listProducts(filters, admin);
    const items = result.items.map(toProductDTO);
    res.json({ data: items, items, pagination: result.pagination });
  });

  return {
    list: list(false),
    listAdmin: list(true),
    getAdmin: asyncHandler(async (req, res) => {
      res.json(toProductDTO(await productService.getProductById(idSchema.parse(req.params.id), true)));
    }),
    inventorySummary: asyncHandler(async (_req, res) => {
      res.json(await productService.inventorySummary());
    }),
    adjustStock: asyncHandler(async (req, res) => {
      const product = await productService.adjustStock(idSchema.parse(req.params.id), adjustStockSchema.parse(req.body), req.user.id);
      res.json(toProductDTO(product));
    }),
    inventoryHistory: asyncHandler(async (req, res) => {
      const { page, limit } = listProductsQuerySchema.parse(req.query);
      res.json(await productService.listInventoryTransactions(idSchema.parse(req.params.id), page, limit));
    }),

    getOne: asyncHandler(async (req, res) => {
      const product = await productService.getProductById(idSchema.parse(req.params.id));
      res.json(toProductDTO(product));
    }),
    getImage: asyncHandler(async (req, res) => {
      const bytes = await productService.getProductImage(idSchema.parse(req.params.id));
      res.set('Cross-Origin-Resource-Policy', 'cross-origin');
      res.set('Cache-Control', 'public, no-cache');
      res.type('image/jpeg').send(Buffer.from(bytes));
    }),

    create: asyncHandler(async (req, res) => {
      const input = createProductSchema.parse(req.body);
      const product = await productService.createProduct(input, req.user.id);
      res.status(201).json(toProductDTO(product));
    }),

    update: asyncHandler(async (req, res) => {
      const input = updateProductSchema.parse(req.body);
      const product = await productService.updateProduct(idSchema.parse(req.params.id), input);
      res.json(toProductDTO(product));
    }),

    delete: asyncHandler(async (req, res) => {
      await productService.deleteProduct(idSchema.parse(req.params.id));
      res.status(204).end();
    }),
  };
}

module.exports = { createProductController };
