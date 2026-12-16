const { AppError } = require('../lib/errors');

const publicFields = { id: true, displayName: true, rating: true, content: true, createdAt: true, updatedAt: true };
const visible = { status: 'VISIBLE' };

function createReviewService({ prisma, orderUrl, userUrl, internalApiKey }) {
  async function metadata(url, headers) {
    try {
      const response = await fetch(url, {
        headers: {
          ...headers,
          ...(process.env.RENDER_SERVICE_KEY ? { 'X-Service-Key': process.env.RENDER_SERVICE_KEY } : {}),
        },
        signal: AbortSignal.timeout(Number(process.env.REQUEST_TIMEOUT_MS) || 5000),
        redirect: 'error',
      });
      if (response.ok) return await response.json();
      if ([401, 403].includes(response.status)) throw new AppError(403, 'Unable to verify review permissions');
    } catch (error) {
      if (error instanceof AppError) throw error;
    }
    throw new AppError(503, 'Unable to verify review permissions right now');
  }

  async function requireProduct(productId) {
    const product = await prisma.product.findFirst({ where: { id: productId, isActive: true }, select: { id: true } });
    if (!product) throw new AppError(404, 'Product was not found');
  }

  async function list({ where, page, limit, sort, select }) {
    const [items, total] = await prisma.$transaction([
      prisma.review.findMany({
        where, select, orderBy: [{ createdAt: sort }, { id: sort }], skip: (page - 1) * limit, take: limit,
      }),
      prisma.review.count({ where }),
    ]);
    return { items, pagination: { page, limit, total, totalPages: Math.ceil(total / limit) } };
  }

  async function listPublic(productId, { rating, ...page }) {
    await requireProduct(productId);
    const [result, counts] = await Promise.all([
      list({ ...page, where: { productId, ...visible, rating }, select: publicFields }),
      prisma.review.groupBy({ by: ['rating'], where: { productId, ...visible }, _count: { _all: true } }),
    ]);
    const distribution = Object.fromEntries([1, 2, 3, 4, 5].map((stars) => [stars, 0]));
    let count = 0;
    let sum = 0;
    for (const { rating: stars, _count } of counts) {
      distribution[stars] = _count._all;
      count += _count._all;
      sum += stars * _count._all;
    }
    return { ...result, distribution, average: count ? sum / count : null, count };
  }

  const ownerKey = (productId, userId) => ({ productId_userId: { productId, userId } });

  async function getMine(productId, userId) {
    return prisma.review.findUnique({ where: ownerKey(productId, userId), select: { ...publicFields, status: true } });
  }

  async function create(productId, userId, token, details) {
    await requireProduct(productId);
    const existing = await getMine(productId, userId);
    if (existing && existing.status !== 'DELETED') throw new AppError(409, 'Review already exists');
    const query = new URLSearchParams({ userId, productId });
    const [purchase, profile] = await Promise.all([
      metadata(`${orderUrl}/internal/orders/purchase?${query}`, { 'X-Internal-Key': internalApiKey }),
      metadata(`${userUrl}/api/users/me`, { Authorization: `Bearer ${token}` }),
    ]);
    if (!purchase.verified || profile.data?.id !== userId) throw new AppError(403, 'A completed purchase is required');
    const displayName = profile.data.fullName;
    try {
      if (!existing) {
        return await prisma.review.create({ data: { ...details, productId, userId, displayName }, select: publicFields });
      }
      // A cooling-off period also applies if the owner deletes a review and immediately recreates it.
      const { count } = await prisma.review.updateMany({
        where: { id: existing.id, status: 'DELETED', updatedAt: { lte: new Date(Date.now() - 60000) } },
        data: { ...details, displayName, ...visible },
      });
      if (!count) throw new AppError(429, 'Wait one minute before reposting this review');
      return getMine(productId, userId);
    } catch (error) {
      if (error.code === 'P2002') throw new AppError(409, 'Review already exists');
      throw error;
    }
  }

  async function update(productId, userId, data) {
    const { count } = await prisma.review.updateMany({ where: { productId, userId, ...visible }, data });
    if (!count) throw new AppError(404, 'Review was not found');
  }

  function moderationQueue({ search, rating, from, to, status, ...page }) {
    const where = {
      rating, status,
      ...(search ? { OR: [{ content: { contains: search, mode: 'insensitive' } }, { product: { name: { contains: search, mode: 'insensitive' } } }] } : {}),
      ...(from || to ? { createdAt: { gte: from && new Date(from), lt: to && new Date(to) } } : {}),
    };
    const select = {
      ...publicFields, status: true, product: { select: { id: true, name: true } },
      moderationLog: { orderBy: { createdAt: 'desc' }, take: 20 },
    };
    return list({ ...page, where, select });
  }

  async function moderate(id, adminId, { status, reason }) {
    await prisma.$transaction(async (tx) => {
      const review = await tx.review.findUnique({ where: { id }, select: { status: true } });
      if (!review || review.status === 'DELETED') throw new AppError(404, 'Review was not found');
      if (review.status === status) return;
      const updated = await tx.review.updateMany({ where: { id, status: review.status }, data: { status } });
      if (!updated.count) throw new AppError(409, 'Review changed. Reload and retry.');
      await tx.reviewModerationLog.create({ data: { reviewId: id, adminId, action: status, reason } });
    });
  }

  return { listPublic, getMine, create, update, moderationQueue, moderate };
}

module.exports = { createReviewService };
