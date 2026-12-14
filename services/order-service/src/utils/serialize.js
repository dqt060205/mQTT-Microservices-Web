// Prisma returns Decimal objects (serialized as strings); the API exposes numbers.
function toOrderDTO(order) {
  const { checkoutKey, requestHash, cartSnapshot, legacyStock, operationActor, operation, ...data } = order;
  return {
    ...data,
    totalAmount: Number(order.totalAmount),
    processing: Boolean(operation),
    paymentStatus: order.paymentStatus ?? (order.paymentId ? 'UNKNOWN' : 'PENDING'),
    shippingStatus: ['SHIPPED', 'DELIVERED'].includes(order.status) ? order.status : 'NOT_SHIPPED',
    items: order.items?.map((item) => ({ ...item, unitPrice: Number(item.unitPrice) })),
    history: order.history?.map(({ actorId, ...entry }) => entry),
  };
}

module.exports = { toOrderDTO };
