// Minimal in-memory stand-in for the Prisma calls used by order.service.js
function matches(order, where = {}) {
  return Object.entries(where).every(([key, value]) => {
    if (key === 'OR') return value.some((clause) => matches(order, clause));
    if (value && typeof value === 'object' && Array.isArray(value.in)) return value.in.includes(order[key]);
    if (value && typeof value === 'object' && Array.isArray(value.notIn)) return !value.notIn.includes(order[key]);
    if (value && typeof value === 'object' && Array.isArray(value.array_contains)) {
      return value.array_contains.every((item) => order[key]?.some((stored) => JSON.stringify(stored) === JSON.stringify(item)));
    }
    if (value && typeof value === 'object' && 'not' in value) return order[key] !== value.not;
    return order[key] === value;
  });
}

// Like real Prisma, reads return copies: later updates do not change objects already returned
const copy = (value) => (value == null ? value : structuredClone(value));

function createFakePrisma() {
  const orders = [];
  let seq = 0;
  const client = {
    orders,
    $executeRaw: async () => 0,
    $transaction: (fn) => fn(client),
    orderStatusHistory: {
      async create({ data }) {
        orders.find(({ id }) => id === data.orderId).history.push(copy(data));
      },
    },
    order: {
      async create({ data }) {
        const { items, history, ...rest } = data;
        if (rest.checkoutKey && orders.some((o) => o.userId === rest.userId && o.checkoutKey === rest.checkoutKey)) {
          throw Object.assign(new Error('duplicate key'), { code: 'P2002' });
        }
        const id = `order-${++seq}`;
        const order = {
          id,
          paymentId: null,
          history: [history.create],
          createdAt: new Date(Date.now() + seq), // strictly increasing for ordering
          ...rest,
          items: items.create.map((item, i) => ({ id: `${id}-item-${i}`, ...item })),
        };
        orders.push(order);
        return copy(order);
      },
      async update({ where, data }) {
        const order = orders.find((o) => o.id === where.id);
        Object.assign(order, data);
        return copy(order);
      },
      async findFirst({ where }) {
        return copy(orders.find((o) => matches(o, where)) ?? null);
      },
      async findMany({ where = {}, skip = 0, take = Infinity }) {
        return orders
          .filter((o) => matches(o, where))
          .sort((a, b) => b.createdAt - a.createdAt)
          .slice(skip, skip + take)
          .map(copy);
      },
      async count({ where }) {
        return orders.filter((o) => matches(o, where)).length;
      },
      async updateMany({ where, data }) {
        const hits = orders.filter((o) => matches(o, where));
        hits.forEach((o) => Object.assign(o, data));
        return { count: hits.length };
      },
    },
  };
  return client;
}

module.exports = { createFakePrisma };
