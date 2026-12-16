import { getToken } from './token';
import { sanitizeText } from '../utils/sanitize.js';

const BASE = import.meta.env.VITE_API_URL || '/api';

const ERROR_LABELS = {
  400: 'Dữ liệu chưa hợp lệ. Vui lòng kiểm tra các trường đã nhập.',
  401: 'Thông tin đăng nhập chưa đúng hoặc phiên đã hết hạn.',
  403: 'Bạn không có quyền thực hiện thao tác này.',
  404: 'Không tìm thấy dữ liệu cần truy cập.',
  409: 'Dữ liệu đã thay đổi hoặc bị trùng. Vui lòng tải lại và thử lại.',
  429: 'Bạn đã gửi quá nhiều yêu cầu. Vui lòng thử lại sau.',
};

function errorMessage(data, status) {
  const nested = typeof data?.error === 'string' ? data.error : data?.error?.message;
  const message = data?.message || nested || '';
  if (/^(Linh kiện không còn|Đang chờ|Yêu cầu đã được|Quá nhiều|Đã vượt quá|Request bị|Ảnh |Không đọc được ảnh|Hãy cập nhật họ tên|Số điện thoại phải|Địa chỉ nhận hàng phải)/.test(message)) return message;
  if (data?.error?.code === 'USER_EXISTS') return 'Địa chỉ email này đã được đăng ký.';
  if (/available stock|quantity that is no longer available/i.test(message)) return 'Số lượng yêu cầu vượt quá tồn kho khả dụng.';
  if (/move.*products.*categor/i.test(message)) return 'Hãy chuyển các sản phẩm sang danh mục khác trước khi xóa.';
  if (/already exists.*review|review already exists/i.test(message)) return 'Bạn đã đánh giá sản phẩm này.';
  if (/cannot change stock/i.test(message)) return 'Tồn kho đã thay đổi hoặc số lượng điều chỉnh không hợp lệ.';
  if (/account has been disabled/i.test(message)) return 'Tài khoản của bạn đã bị khóa.';
  return ERROR_LABELS[status] ?? 'Máy chủ chưa xử lý được yêu cầu. Vui lòng thử lại.';
}

async function request(path, { method = 'GET', body, auth = true, idempotencyKey } = {}) {
  const headers = { 'Content-Type': 'application/json' };
  const token = getToken();
  if (auth && token) headers.Authorization = `Bearer ${token}`;
  if (idempotencyKey) headers['Idempotency-Key'] = idempotencyKey;

  let res;
  try {
    res = await fetch(`${BASE}${path}`, { method, headers, body: body ? JSON.stringify(body) : undefined });
  } catch {
    throw new Error('Không kết nối được với máy chủ. Vui lòng thử lại.');
  }
  const data = res.status === 204 ? null : await res.json().catch(() => null);
  if (!res.ok) {
    const err = new Error(errorMessage(data, res.status));
    err.status = res.status;
    throw err;
  }
  return data;
}

// Accepts [..], { items: [..] } or { data: [..] }
const toList = (d) => (Array.isArray(d) ? d : d?.items ?? d?.data ?? []);

// user-service wraps successful answers as { success, data }
const unwrap = (d) =>
  d && typeof d === 'object' && !Array.isArray(d) && 'success' in d && 'data' in d ? d.data : d;

// Backend user: { id, email, fullName, role: 'USER' | 'ADMIN', ... } -> what the pages expect: name, role in lower case
const toUser = (u) =>
  u ? { ...u, name: u.fullName ?? u.name ?? '', role: String(u.role ?? 'user').toLowerCase() } : u;

// product-service sends price as a string ("49.99"); the pages do arithmetic with it
const withNumericPrice = (p) => (p ? { ...p, price: Number(p.price) } : p);

// ---- users ----
export const login = async (email, password) => {
  const { token, ...user } = unwrap(
    await request('/users/login', { method: 'POST', body: { email, password }, auth: false }),
  );
  return { token, user: toUser(user) };
};
export const register = async ({ name, email, password }) => {
  await request('/users/register', {
    method: 'POST',
    body: { fullName: sanitizeText(name), email: sanitizeText(email), password },
    auth: false,
  });
  return login(sanitizeText(email), password);
};
export const me = async () => toUser(unwrap(await request('/users/me')));
export const updateProfile = async (profile) => toUser(unwrap(await request('/users/me', { method: 'PATCH', body: profile })));

// ---- products & categories ----
const SORTS = {
  newest: { sortBy: 'createdAt', sortOrder: 'desc' },
  'price-asc': { sortBy: 'price', sortOrder: 'asc' },
  'price-desc': { sortBy: 'price', sortOrder: 'desc' },
  name: { sortBy: 'name', sortOrder: 'asc' },
};

export const listCategories = async () => toList(await request('/categories', { auth: false }));

export async function saveCategory(id, body) {
  const category = await request(id ? `/categories/${encodeURIComponent(id)}` : '/categories', { method: id ? 'PATCH' : 'POST', body });
  categoryCache.at = 0;
  return category;
}

export async function deleteCategory(id) {
  await request(`/categories/${encodeURIComponent(id)}`, { method: 'DELETE' });
  categoryCache.at = 0;
}

// The pages filter by a display name ("Boards"), the backend by slug ("development-boards").
let categoryCache = { at: 0, list: [] };
async function categorySlug(input) {
  if (!input) return undefined; // no filter
  if (Date.now() - categoryCache.at > 60000) {
    categoryCache = { at: Date.now(), list: await listCategories() };
  }
  const wanted = String(input).trim().toLowerCase();
  const hit =
    categoryCache.list.find((c) => c.slug?.toLowerCase() === wanted || c.name?.toLowerCase() === wanted) ??
    categoryCache.list.find((c) => c.name?.toLowerCase().includes(wanted));
  return hit ? hit.slug : null; // null = this category does not exist
}

export const searchProducts = async ({
  q,
  category,
  sort = 'newest',
  minPrice,
  maxPrice,
  inStock,
  page = 1,
  limit = 12,
} = {}) => {
  const slug = await categorySlug(category);
  if (slug === null) return { items: [], pagination: { page: 1, limit, total: 0, totalPages: 1 } };

  const params = new URLSearchParams({ page: String(page), limit: String(limit) });
  const { sortBy, sortOrder } = SORTS[sort] ?? SORTS.newest;
  params.set('sortBy', sortBy);
  params.set('sortOrder', sortOrder);
  if (q) params.set('search', q);
  if (slug) params.set('category', slug);
  if (minPrice !== undefined) params.set('minPrice', String(minPrice));
  if (maxPrice !== undefined) params.set('maxPrice', String(maxPrice));
  if (inStock) params.set('inStock', 'true');

  const data = await request(`/products?${params}`, { auth: false });
  const items = toList(data).map(withNumericPrice);
  return { items, pagination: data?.pagination ?? { page, limit, total: items.length, totalPages: 1 } };
};
export const listProducts = async ({ q, category } = {}) =>
  (await searchProducts({ q, category, limit: 100 })).items;
export const getProduct = async (id) =>
  withNumericPrice(await request(`/products/${encodeURIComponent(id)}`, { auth: false }));
export const getTutorialsByProduct = async (productId) =>
  toList(await request(`/tutorials/product/${encodeURIComponent(productId)}`, { auth: false }));

// Tutorials page: filter by category / keyword, paginated ({ items, pagination })
export const listTutorials = async ({ q, category, page = 1, limit = 9 } = {}) => {
  const params = new URLSearchParams({ page: String(page), limit: String(limit), sortBy: 'createdAt', sortOrder: 'asc' });
  if (q) params.set('search', q);
  if (category) params.set('category', category);
  const data = await request(`/tutorials?${params}`, { auth: false });
  const items = toList(data);
  return { items, pagination: data?.pagination ?? { page, limit, total: items.length, totalPages: 1 } };
};
export const getTutorialBySlug = (slug) => request(`/tutorials/slug/${encodeURIComponent(slug)}`, { auth: false });

// ---- product admin (the backend only accepts these from an ADMIN token) ----
const toPayload = (f) => ({
  name: sanitizeText(f.name),
  sku: sanitizeText(f.sku),
  description: sanitizeText(f.description),
  price: Number(f.price),
  ...(f.imageJpeg ? { imageJpeg: f.imageJpeg } :
    f.imageUrl !== undefined ? { imageUrl: sanitizeText(f.imageUrl) || null } : {}),
  categoryId: f.categoryId || null,
});
export const createProduct = async (form) =>
  withNumericPrice(await request('/products', { method: 'POST', body: { ...toPayload(form), stock: Number(form.stock) } }));
export const updateProduct = async (id, form) =>
  withNumericPrice(await request(`/products/${encodeURIComponent(id)}`, {
    method: 'PATCH', body: { ...toPayload(form), isActive: form.isActive },
  }));
export const deleteProduct = (id) => request(`/products/${encodeURIComponent(id)}`, { method: 'DELETE' });

function query(params) {
  return new URLSearchParams(Object.entries(params).filter(([, value]) => value != null && value !== '')).toString();
}

export const adminListProducts = (filters) => request(`/products/admin?${query(filters)}`);
export const adminGetProduct = (id) => request(`/products/admin/${encodeURIComponent(id)}`);
export const inventorySummary = () => request('/products/admin/summary');
export const inventoryHistory = (id, page) => request(`/products/${encodeURIComponent(id)}/inventory?${query({ page })}`);
export const adjustInventory = (id, body) => request(`/products/${encodeURIComponent(id)}/inventory`, { method: 'POST', body });
export const updateLowStockThreshold = (id, lowStockThreshold) =>
  request(`/products/${encodeURIComponent(id)}`, { method: 'PATCH', body: { lowStockThreshold } });

const reviewsPath = (id) => `/products/${encodeURIComponent(id)}/reviews`;
export const listReviews = (id, filters) => request(`${reviewsPath(id)}?${query(filters)}`, { auth: false });
export const getMyReview = (id) => request(`${reviewsPath(id)}/mine`);
export const saveReview = (id, editing, body) => request(`${reviewsPath(id)}${editing ? '/mine' : ''}`, { method: editing ? 'PATCH' : 'POST', body });
export const deleteReview = (id) => request(`${reviewsPath(id)}/mine`, { method: 'DELETE' });
export const adminListReviews = (filters) => request(`/products/admin/reviews?${query(filters)}`);
export const moderateReview = (id, body) => request(`/products/admin/reviews/${encodeURIComponent(id)}`, { method: 'PATCH', body });

// ---- cart (items are enriched with their product for display) ----
export const getCart = async () => {
  const cart = await request('/cart');
  const items = cart?.items ?? [];
  const products = await Promise.all(
    items.map((i) =>
      i.product
        ? { id: i.productId, ...i.product, price: Number(i.product.price) }
        : getProduct(i.productId).catch(() => null),
    ),
  );
  return items.map((i, idx) => ({ ...i, product: products[idx] })).filter((i) => i.product);
};
export const addCartItem = (productId, quantity = 1) =>
  request('/cart/items', { method: 'POST', body: { productId, quantity } });
export const updateCartItem = (itemId, quantity) =>
  request(`/cart/items/${itemId}`, { method: 'PATCH', body: { quantity } });
export const removeCartItem = (itemId) => request(`/cart/items/${itemId}`, { method: 'DELETE' });

// ---- orders (order-service) ----
export const createOrder = (shipping = {}, idempotencyKey) =>
  request('/orders', { method: 'POST', body: shipping, idempotencyKey });
export const listOrders = async () => toList(await request('/orders?limit=50'));
export const listOrderPage = (filters) => request(`/orders?${query(filters)}`);
export const getOrder = (id) => request(`/orders/${encodeURIComponent(id)}`);
export const getPayment = (id) => request(`/payments/${encodeURIComponent(id)}`);
export const cancelOrder = (id) => request(`/orders/${encodeURIComponent(id)}/cancel`, { method: 'PATCH' });
export const adminListOrders = (filters) => request(`/orders/all?${query(filters)}`);
export const rejectOrder = (id, reason) => request(`/orders/${encodeURIComponent(id)}/reject`, { method: 'PATCH', body: { reason } });
export const updateOrder = (id, status) => request(`/orders/${encodeURIComponent(id)}/status`, { method: 'PATCH', body: { status } });
export const orderReport = (year, month) => request(`/orders/report?${query({ year, month })}`);
