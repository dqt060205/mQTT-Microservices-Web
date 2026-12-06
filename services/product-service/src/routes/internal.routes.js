const { Router } = require('express');
const { requireInternalKey } = require('../middlewares/internal');
const { stockItemsSchema } = require('../validators/stock.schema');

const asyncHandler = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);

/** Service-to-service API (used by order-service). Not routed by the gateway. */
function createInternalRouter(productService) {
  const router = Router();
  router.use(requireInternalKey);

  // Atomically take stock for every line, or nothing at all (409 if any line is short).
  router.post('/products/stock/reserve', asyncHandler(async (req, res) => {
    const { items } = stockItemsSchema.parse(req.body);
    await productService.reserveStock(items);
    res.status(204).end();
  }));

  // Give stock back (failed payment, cancelled order).
  router.post('/products/stock/release', asyncHandler(async (req, res) => {
    const { items } = stockItemsSchema.parse(req.body);
    await productService.releaseStock(items);
    res.status(204).end();
  }));

  return router;
}

module.exports = { createInternalRouter };
