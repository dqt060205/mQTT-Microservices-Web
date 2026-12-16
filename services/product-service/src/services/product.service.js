const { AppError } = require('../lib/errors');
const { createInventoryService } = require('./inventory.service');
const { randomUUID } = require('node:crypto');
const { normalizeImage, imagePath } = require('../utils/product-image');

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
  async function listProducts(filters, admin = false) {
    const { page, limit, search, category, minPrice, maxPrice, inStock, stockStatus, sortBy, sortOrder } = filters;
    const where = admin ? {} : { isActive: true };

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

    if (stockStatus === 'out') where.stock = 0;
    if (stockStatus === 'low') where.stock = { gt: 0, lte: prisma.product.fields.lowStockThreshold };
    if (stockStatus === 'available') where.stock = { gt: prisma.product.fields.lowStockThreshold };

    const [products, total] = await prisma.$transaction([
      prisma.product.findMany({
        where,
        include: productInclude,
        orderBy: [{ [sortBy]: sortOrder }, { id: 'asc' }],
        skip: (page - 1) * limit,
        take: limit,
      }),
      prisma.product.count({ where }),
    ]);

    return {
      items: await withRatings(products),
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
      },
    };
  }

  async function getProductById(id, admin = false) {
    const product = await prisma.product.findFirst({
      where: { id, ...(admin ? {} : { isActive: true }) },
      include: productInclude,
    });

    if (!product) {
      throw new AppError(404, 'Product was not found');
    }

    return (await withRatings([product]))[0];
  }

  async function getProductImage(id) {
    const image = await prisma.productImage.findUnique({ where: { productId: id }, select: { bytes: true } });
    if (!image) throw new AppError(404, 'Product image was not found');
    return image.bytes;
  }

  async function createProduct({ imageJpeg, ...input }, actorId) {
    if (input.categoryId) {
      const exists = await prisma.category.findUnique({ where: { id: input.categoryId } });
      if (!exists) throw new AppError(400, 'Selected category does not exist');
    }

    const id = imageJpeg ? randomUUID() : undefined;
    return prisma.product.create({
      data: {
        ...input,
        ...(id ? { id, imageUrl: imagePath(id), image: { create: { bytes: normalizeImage(imageJpeg) } } } : {}),
        ...(input.stock > 0 ? { inventoryTransactions: {
          create: { before: 0, delta: input.stock, after: input.stock, reason: 'INITIAL_STOCK', actorId },
        } } : {}),
      },
      include: productInclude,
    });
  }

  async function updateProduct(id, { imageJpeg, ...input }) {
    const existing = await prisma.product.findUnique({ where: { id } });
    if (!existing) throw new AppError(404, 'Product was not found');

    if (input.categoryId) {
      const exists = await prisma.category.findUnique({ where: { id: input.categoryId } });
      if (!exists) throw new AppError(400, 'Selected category does not exist');
    }

    const bytes = imageJpeg ? normalizeImage(imageJpeg) : null;
    const update = (db) => db.product.update({
      where: { id },
      data: bytes ? { ...input, imageUrl: imagePath(id) } : input,
      include: productInclude,
    });
    if (!bytes && input.imageUrl === undefined) return update(prisma);

    return prisma.$transaction(async (db) => {
      const product = await update(db);
      const where = { productId: id };
      if (bytes) await db.productImage.upsert({ where, update: { bytes }, create: { ...where, bytes } });
      else await db.productImage.deleteMany({ where });
      return product;
    });
  }

  async function deleteProduct(id) {
    const existing = await prisma.product.findUnique({ where: { id } });
    if (!existing) throw new AppError(404, 'Product was not found');

    await prisma.product.update({ where: { id }, data: { isActive: false } });
  }

  async function withRatings(products) {
    if (!products.length) return products;
    const ratings = await prisma.review.groupBy({
      by: ['productId'],
      where: { productId: { in: products.map(({ id }) => id) }, status: 'VISIBLE' },
      _avg: { rating: true },
      _count: { rating: true },
    });
    const byId = new Map(ratings.map((entry) => [entry.productId, entry]));
    return products.map((product) => ({
      ...product,
      rating: byId.get(product.id)?._avg.rating ?? null,
      reviewCount: byId.get(product.id)?._count.rating ?? 0,
    }));
  }

  async function inventorySummary() {
    const isActive = true;
    const [totalProducts, lowStock, outOfStock] = await prisma.$transaction([
      prisma.product.count({ where: { isActive } }),
      prisma.product.count({ where: { isActive, stock: { gt: 0, lte: prisma.product.fields.lowStockThreshold } } }),
      prisma.product.count({ where: { isActive, stock: 0 } }),
    ]);
    return { totalProducts, lowStock, outOfStock };
  }

  return {
    ...createInventoryService(prisma),
    inventorySummary,
    listProducts,
    getProductById,
    getProductImage,
    createProduct,
    updateProduct,
    deleteProduct,
  };
}

module.exports = { createProductService };
