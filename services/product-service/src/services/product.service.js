const { AppError } = require('../lib/errors');

const productInclude = {
  category: {
    select: {
      id: true,
      name: true,
      slug: true,
    },
  },
};

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function createProductService({ prisma }) {
  async function listProducts(filters) {
    const { page, limit, search, category, minPrice, maxPrice, inStock, sortBy, sortOrder } = filters;
    const where = {};

    if (search) {
      where.OR = [
        { name: { contains: search, mode: 'insensitive' } },
        { sku: { contains: search, mode: 'insensitive' } },
        { description: { contains: search, mode: 'insensitive' } },
      ];
    }

    if (category) {
      if (UUID_REGEX.test(category)) {
        where.categoryId = category;
      } else {
        where.category = { is: { slug: category } };
      }
    }

    if (minPrice !== undefined || maxPrice !== undefined) {
      where.price = {};
      if (minPrice !== undefined) where.price.gte = minPrice;
      if (maxPrice !== undefined) where.price.lte = maxPrice;
    }

    if (inStock !== undefined) {
      where.stock = inStock ? { gt: 0 } : 0;
    }

    const [products, total] = await prisma.$transaction([
      prisma.product.findMany({
        where,
        include: productInclude,
        orderBy: { [sortBy]: sortOrder },
        skip: (page - 1) * limit,
        take: limit,
      }),
      prisma.product.count({ where }),
    ]);

    return {
      items: products,
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
      },
    };
  }

  async function getProductById(id) {
    const product = await prisma.product.findUnique({
      where: { id },
      include: productInclude,
    });

    if (!product) {
      throw new AppError(404, 'Product was not found');
    }

    return product;
  }

  async function createProduct(input) {
    if (input.categoryId) {
      const exists = await prisma.category.findUnique({ where: { id: input.categoryId } });
      if (!exists) throw new AppError(400, 'Selected category does not exist');
    }

    return prisma.product.create({
      data: input,
      include: productInclude,
    });
  }

  async function updateProduct(id, input) {
    const existing = await prisma.product.findUnique({ where: { id } });
    if (!existing) throw new AppError(404, 'Product was not found');

    if (input.categoryId) {
      const exists = await prisma.category.findUnique({ where: { id: input.categoryId } });
      if (!exists) throw new AppError(400, 'Selected category does not exist');
    }

    return prisma.product.update({
      where: { id },
      data: input,
      include: productInclude,
    });
  }

  async function deleteProduct(id) {
    const existing = await prisma.product.findUnique({ where: { id } });
    if (!existing) throw new AppError(404, 'Product was not found');

    await prisma.product.delete({ where: { id } });
  }

  // Same product twice in one request is treated as one line with the summed quantity
  function mergeLines(items) {
    const byId = new Map();
    for (const { productId, quantity } of items) {
      byId.set(productId, (byId.get(productId) ?? 0) + quantity);
    }
    return [...byId.entries()].map(([productId, quantity]) => ({ productId, quantity }));
  }

  async function reserveStock(items) {
    const lines = mergeLines(items);
    // Interactive transaction: any short line throws and rolls back the whole reservation
    await prisma.$transaction(async (tx) => {
      for (const { productId, quantity } of lines) {
        // Conditional decrement: never goes below zero, even with concurrent orders
        const { count } = await tx.product.updateMany({
          where: { id: productId, stock: { gte: quantity } },
          data: { stock: { decrement: quantity } },
        });
        if (count === 0) {
          const product = await tx.product.findUnique({ where: { id: productId } });
          if (!product) throw new AppError(404, `Product ${productId} was not found`);
          throw new AppError(409, `Not enough stock for "${product.name}"`);
        }
      }
    });
  }

  async function releaseStock(items) {
    const lines = mergeLines(items);
    await prisma.$transaction(async (tx) => {
      for (const { productId, quantity } of lines) {
        // A product deleted in the meantime is simply skipped
        await tx.product.updateMany({
          where: { id: productId },
          data: { stock: { increment: quantity } },
        });
      }
    });
  }

  return {
    reserveStock,
    releaseStock,
    listProducts,
    getProductById,
    createProduct,
    updateProduct,
    deleteProduct,
  };
}

module.exports = { createProductService };
