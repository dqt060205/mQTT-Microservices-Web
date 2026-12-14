const { Router } = require('express');
const { z } = require('zod');
const { authenticate, requireAdmin } = require('../middlewares/auth');

const id = z.string().uuid();
const star = z.coerce.number().int().min(1).max(5);
const querySchema = z.object({
  page: z.coerce.number().int().min(1).max(10000).default(1),
  limit: z.coerce.number().int().min(1).max(50).default(10),
  rating: star.optional(),
  sort: z.enum(['asc', 'desc']).default('desc'),
});
const adminQuery = querySchema.extend({
  search: z.string().trim().max(160).optional(),
  from: z.string().datetime({ offset: true }).optional(),
  to: z.string().datetime({ offset: true }).optional(),
  status: z.enum(['VISIBLE', 'HIDDEN', 'DELETED']).optional(),
});
const input = z.object({
  rating: z.number().int().min(1).max(5),
  content: z.string().trim().min(1).max(2000),
}).strict();
const decision = z.object({
  status: z.enum(['VISIBLE', 'HIDDEN']),
  reason: z.string().trim().min(1).max(500),
}).strict();

const handle = (route) => (req, res, next) => Promise.resolve(route(req, res)).catch(next);

function createReviewRouter(reviews) {
  const router = Router();
  router.get('/admin/reviews', requireAdmin, handle(async (req, res) => {
    res.json(await reviews.moderationQueue(adminQuery.parse(req.query)));
  }));
  router.patch('/admin/reviews/:id', requireAdmin, handle(async (req, res) => {
    await reviews.moderate(id.parse(req.params.id), id.parse(req.user.id), decision.parse(req.body));
    res.status(204).end();
  }));
  router.get('/:id/reviews', handle(async (req, res) => {
    res.json(await reviews.listPublic(id.parse(req.params.id), querySchema.parse(req.query)));
  }));
  router.get('/:id/reviews/mine', authenticate, handle(async (req, res) => {
    res.json(await reviews.getMine(id.parse(req.params.id), id.parse(req.user.id)));
  }));
  router.post('/:id/reviews', authenticate, handle(async (req, res) => {
    res.status(201).json(await reviews.create(id.parse(req.params.id), id.parse(req.user.id), req.token, input.parse(req.body)));
  }));
  router.patch('/:id/reviews/mine', authenticate, handle(async (req, res) => {
    await reviews.update(id.parse(req.params.id), id.parse(req.user.id), input.parse(req.body));
    res.status(204).end();
  }));
  router.delete('/:id/reviews/mine', authenticate, handle(async (req, res) => {
    await reviews.update(id.parse(req.params.id), id.parse(req.user.id), { status: 'DELETED' });
    res.status(204).end();
  }));
  return router;
}

module.exports = { createReviewRouter };
