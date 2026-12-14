const monthStart = (year, month) => new Date(Date.UTC(year, month - 1, 1, -7));

function createRevenueReport(prisma) {
  return async ({ year, month }) => {
    const start = monthStart(year, month);
    const end = monthStart(year, month + 1);
    const previous = monthStart(year, month - 1);
    const yearStart = monthStart(year, 1);
    const yearEnd = monthStart(year + 1, 1);
    const completed = (gte, lt) => ({ status: 'DELIVERED', completedAt: { gte, lt } });
    const inPeriod = { createdAt: { gte: start, lt: end } };
    const [lifetime, current, prior, statuses, recent, monthly, top, omitted, allOrders] = await prisma.$transaction([
      prisma.order.aggregate({ where: { status: 'DELIVERED' }, _sum: { totalAmount: true } }),
      prisma.order.aggregate({ where: completed(start, end), _sum: { totalAmount: true } }),
      prisma.order.aggregate({ where: completed(previous, start), _sum: { totalAmount: true } }),
      prisma.order.groupBy({ by: ['status'], where: inPeriod, _count: { _all: true } }),
      prisma.order.findMany({
        where: inPeriod, orderBy: [{ createdAt: 'desc' }, { id: 'desc' }], take: 8,
        select: { id: true, status: true, totalAmount: true, createdAt: true },
      }),
      prisma.$queryRaw`
        SELECT month, SUM(revenue)::numeric AS revenue, SUM(orders)::int AS orders FROM (
          SELECT EXTRACT(MONTH FROM ("completedAt" AT TIME ZONE 'UTC' AT TIME ZONE 'Asia/Ho_Chi_Minh'))::int AS month,
                 SUM("totalAmount") AS revenue, 0 AS orders
          FROM "Order" WHERE status = 'DELIVERED' AND "completedAt" >= ${yearStart} AND "completedAt" < ${yearEnd}
          GROUP BY 1
          UNION ALL
          SELECT EXTRACT(MONTH FROM ("createdAt" AT TIME ZONE 'UTC' AT TIME ZONE 'Asia/Ho_Chi_Minh'))::int AS month,
                 0 AS revenue, COUNT(*) AS orders
          FROM "Order" WHERE "createdAt" >= ${yearStart} AND "createdAt" < ${yearEnd}
          GROUP BY 1
        ) monthly GROUP BY month ORDER BY month
      `,
      prisma.$queryRaw`
        SELECT i."productId", MAX(i."productName") AS name, SUM(i.quantity)::int AS quantity
        FROM "OrderItem" i JOIN "Order" o ON o.id = i."orderId"
        WHERE o.status = 'DELIVERED' AND o."completedAt" >= ${start} AND o."completedAt" < ${end}
        GROUP BY i."productId" ORDER BY quantity DESC, i."productId" LIMIT 8
      `,
      prisma.order.count({ where: { status: 'DELIVERED', completedAt: null } }),
      prisma.order.count(),
    ]);
    const currentRevenue = current._sum.totalAmount;
    const priorRevenue = prior._sum.totalAmount;
    const byMonth = new Map(monthly.map((value) => [value.month, value]));
    return {
      year, month, timeZone: 'Asia/Ho_Chi_Minh', completedWithoutDate: omitted,
      totalRevenue: lifetime._sum.totalAmount?.toFixed(2) ?? '0.00',
      revenue: currentRevenue?.toFixed(2) ?? '0.00',
      previousRevenue: priorRevenue?.toFixed(2) ?? '0.00',
      growth: priorRevenue?.gt(0) ? Number(priorRevenue.neg().plus(currentRevenue ?? 0).times(100).div(priorRevenue).toFixed(2)) : null,
      totalOrders: statuses.reduce((sum, row) => sum + row._count._all, 0),
      allOrders,
      statuses: Object.fromEntries(statuses.map((row) => [row.status, row._count._all])),
      recent, top,
      monthly: Array.from({ length: 12 }, (_, index) => ({
        month: index + 1,
        revenue: byMonth.get(index + 1)?.revenue.toFixed(2) ?? '0.00',
        orders: byMonth.get(index + 1)?.orders ?? 0,
      })),
    };
  };
}

module.exports = { createRevenueReport };
