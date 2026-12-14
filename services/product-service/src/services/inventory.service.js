const { AppError } = require('../lib/errors');

function mergeLines(items) {
  const quantities = new Map();
  for (const { productId, quantity } of items) {
    quantities.set(productId, (quantities.get(productId) ?? 0) + quantity);
  }
  return [...quantities].sort(([a], [b]) => a.localeCompare(b))
    .map(([productId, quantity]) => ({ productId, quantity }));
}

function createInventoryService(prisma) {
  async function changeStock(tx, productId, delta, { orderId, actorId, reason, active, expectedStock }) {
    const { count } = await tx.product.updateMany({
      where: {
        id: productId,
        ...(active ? { isActive: true } : {}),
        stock: { gte: Math.max(0, -delta), lte: 2147483647 - Math.max(0, delta), equals: expectedStock },
      },
      data: { stock: { increment: delta } },
    });
    const product = await tx.product.findUnique({ where: { id: productId } });
    if (!product || (active && !product.isActive)) throw new AppError(404, 'Product was not found');
    if (!count) throw new AppError(409, `Cannot change stock for "${product.name}". Refresh the current quantity.`);
    await tx.inventoryTransaction.create({
      data: { productId, before: product.stock - delta, delta, after: product.stock, orderId, actorId, reason },
    });
    return product;
  }

  async function reserveStock(items, orderId) {
    const lines = mergeLines(items);
    return prisma.$transaction(async (tx) => {
      const { count } = await tx.inventoryReservation.createMany({
        data: [{ orderId, items: lines, status: 'HELD' }],
        skipDuplicates: true,
      });
      if (!count) {
        const reservation = await tx.inventoryReservation.findUnique({ where: { orderId } });
        const matches = reservation.items.length === lines.length && lines.every((line, i) =>
          line.productId === reservation.items[i].productId && line.quantity === reservation.items[i].quantity);
        if (!matches || reservation.status === 'RELEASED') throw new AppError(409, 'Reservation cannot be reused');
        return;
      }
      for (const { productId, quantity } of lines) {
        await changeStock(tx, productId, -quantity, { orderId, reason: 'ORDER_RESERVED', active: true });
      }
    });
  }

  async function confirmStock(orderId) {
    const { count } = await prisma.inventoryReservation.updateMany({
      where: { orderId, status: { in: ['HELD', 'CONFIRMED'] } },
      data: { status: 'CONFIRMED' },
    });
    if (!count) throw new AppError(409, 'Order has no active reservation');
  }

  async function releaseStock(items, orderId, legacy = false) {
    await prisma.$transaction(async (tx) => {
      // A durable record also prevents a delayed reserve request from taking stock after release.
      const inserted = await tx.inventoryReservation.createMany({
        data: [{ orderId, items: [], status: 'RELEASED' }],
        skipDuplicates: true,
      });
      let lines = legacy && inserted.count ? mergeLines(items) : [];
      if (!inserted.count) {
        const { count } = await tx.inventoryReservation.updateMany({
          where: { orderId, status: { in: ['HELD', 'CONFIRMED'] } },
          data: { status: 'RELEASED' },
        });
        if (!count) return;
        const reservation = await tx.inventoryReservation.findUnique({ where: { orderId } });
        lines = reservation.items;
      }
      for (const { productId, quantity } of lines) {
        if (legacy && !await tx.product.findUnique({ where: { id: productId } })) continue;
        await changeStock(tx, productId, quantity, { orderId, reason: 'ORDER_RELEASED' });
      }
    });
  }

  function adjustStock(productId, { delta, reason, expectedStock }, actorId) {
    return prisma.$transaction((tx) => changeStock(tx, productId, delta, { actorId, reason, expectedStock }));
  }

  async function listInventoryTransactions(productId, page, limit) {
    const where = { productId };
    const [items, total] = await prisma.$transaction([
      prisma.inventoryTransaction.findMany({ where, orderBy: [{ createdAt: 'desc' }, { id: 'desc' }], skip: (page - 1) * limit, take: limit }),
      prisma.inventoryTransaction.count({ where }),
    ]);
    return { items, pagination: { page, limit, total, totalPages: Math.ceil(total / limit) } };
  }

  return { reserveStock, releaseStock, confirmStock, adjustStock, listInventoryTransactions };
}

module.exports = { createInventoryService };
