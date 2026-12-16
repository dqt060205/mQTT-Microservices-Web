// In-browser fake backend (localStorage) so the UI works before the other services exist.
// Demo account: demo@mqtt.dev / demo1234
import { getToken } from './token';
import { CATEGORIES } from '../utils/format.js';
import { hasShippingProfile } from '../utils/profile.js';

const delay = (ms = 150) => new Promise((r) => setTimeout(r, ms));
const read = (k, d) => {
  try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; }
};
const write = (k, v) => localStorage.setItem(k, JSON.stringify(v));
const fail = (message, status = 400) => Object.assign(new Error(message), { status });

const P = (id, name, category, price, stock, rating, reviewCount, description, bullets) =>
  ({ id: String(id), name, category, price, stock, rating, reviewCount, description, bullets });

const PRODUCTS = [
  P(1, 'ESP32-S3 DevKitC-1 (WiFi + BLE)', 'Boards', 189000, 42, 4.7, 1284, 'Vi điều khiển hai nhân có Wi-Fi và Bluetooth 5, dùng cho cảm biến và cổng kết nối.', ['Xtensa LX7 hai nhân, tối đa 240 MHz', 'WiFi 802.11 b/g/n and Bluetooth 5 LE', '45 chân GPIO lập trình được', 'Hỗ trợ Arduino IDE, ESP-IDF và MicroPython']),
  P(2, 'Raspberry Pi Pico W', 'Boards', 159000, 60, 4.6, 932, 'Bo RP2040 tích hợp Wi-Fi, phù hợp để bắt đầu với MicroPython.', ['Arm Cortex-M0+ hai nhân, 133 MHz', 'Wi-Fi 2,4 GHz tích hợp', '26 chân GPIO, 3 ngõ vào ADC', 'Máy trạng thái I/O lập trình được (PIO)']),
  P(3, 'Arduino Uno R4 WiFi', 'Boards', 649000, 18, 4.5, 411, 'Bo kiểu dáng Uno, dùng vi điều khiển Renesas 32 bit và ESP32-S3 để kết nối.', ['Renesas RA4M1, 48 MHz', 'Ma trận LED 12×8 tích hợp', 'Đầu nối Qwiic', 'Tương thích mạch mở rộng Uno']),
  P(4, 'STM32 Nucleo-64 F446RE', 'Boards', 399000, 9, 4.8, 276, 'Bo phát triển Cortex-M4F tích hợp bộ gỡ lỗi ST-LINK.', ['STM32F446RE, 180 MHz, FPU', 'ST-LINK/V2-1 tích hợp', 'Hàng chân Arduino Uno V3 và ST morpho', 'Hỗ trợ STM32CubeIDE và FreeRTOS']),
  P(5, 'Cảm biến nhiệt độ độ ẩm DHT22', 'Sensors', 79000, 120, 4.3, 2210, 'Cảm biến số đã hiệu chuẩn, dùng để theo dõi môi trường trong nhà.', ['Độ ẩm 0–100% RH, nhiệt độ -40 đến 80 °C', 'Ngõ ra số một dây', 'Nguồn 3,3–5 V', 'Đọc một lần mỗi 2 giây']),
  P(6, 'Mô-đun BME280 đo áp suất, nhiệt độ và độ ẩm', 'Sensors', 95000, 75, 4.6, 640, 'Ba chức năng đo môi trường trên cùng mô-đun I2C/SPI.', ['Áp suất 300–1100 hPa', 'Giao tiếp I2C và SPI', 'Tiêu thụ thấp, phù hợp thiết bị dùng pin', 'Mức logic 3,3 V']),
  P(7, 'Cảm biến chuyển động PIR HC-SR501', 'Sensors', 29000, 200, 4.2, 3105, 'Cảm biến hồng ngoại thụ động dùng để phát hiện chuyển động và báo động.', ['Phạm vi phát hiện tới 7 m', 'Chỉnh được độ trễ và độ nhạy', 'Nguồn 5–20 V', 'Chân ngõ ra số']),
  P(8, 'Cảm biến chất lượng không khí MQ-135', 'Sensors', 45000, 5, 4.1, 518, 'Cảm biến khí dùng để theo dõi amoniac, benzen, khói và nồng độ CO₂ tương đương.', ['Ngõ ra tương tự và số', 'Cần thời gian làm nóng', 'Nguồn 5 V', 'Hiệu chuẩn trước khi sử dụng']),
  P(9, 'Mô-đun LoRa SX1278 433 MHz', 'Wireless', 129000, 33, 4.4, 387, 'Mô-đun vô tuyến tầm xa, tiêu thụ thấp cho mạng cảm biến.', ['Tầm hoạt động vài kilômét ở khu vực thoáng', 'Giao tiếp SPI', 'Băng tần 433 MHz', 'Hỗ trợ thư viện Arduino LoRa']),
  P(10, 'Mô-đun RFID MFRC522 (13,56 MHz)', 'Wireless', 49000, 0, 4.5, 1190, 'Đầu đọc và ghi RFID kèm thẻ và móc khóa cho dự án kiểm soát truy cập.', ['Đọc thẻ MIFARE 1K', 'Giao tiếp SPI', 'Mức logic 3,3 V', 'Kèm một thẻ và một móc khóa']),
  P(11, 'Mô-đun relay 4 kênh 5 V', 'Actuators', 55000, 88, 4.4, 1740, 'Relay cách ly quang để vi điều khiển đóng ngắt đèn hoặc bơm.', ['4 kênh, tiếp điểm 10 A / 250 VAC', 'Cách ly quang', 'Kích mức thấp', 'Đèn LED báo trạng thái từng kênh']),
  P(12, 'Màn hình OLED SSD1306 0,96″ (I2C)', 'Displays', 59000, 150, 4.6, 2860, 'OLED đơn sắc 128×64 nhỏ gọn để hiển thị số đo và danh sách điều khiển.', ['128×64 điểm ảnh, I2C', 'Tự phát sáng, độ tương phản cao', 'Nguồn 3,3–5 V', 'Thư viện Adafruit_SSD1306 và U8g2']),
];

// Admin edits are saved in localStorage; until the first edit the seed list above is used.
const PRODUCT_KEY = 'mqtt_mock_products';
const products = () => read(PRODUCT_KEY, PRODUCTS);
const saveProducts = (list) => write(PRODUCT_KEY, list);

const TUTORIALS = [
  { id: 't1', productId: '1', title: 'Nhấp nháy LED trên ESP32-S3 bằng Arduino IDE', level: 'Beginner', minutes: 10, summary: 'Cài gói bo mạch, nạp chương trình đầu tiên và xem kết quả ở màn hình nối tiếp.' },
  { id: 't2', productId: '1', title: 'Gửi dữ liệu cảm biến từ ESP32 qua MQTT', level: 'Intermediate', minutes: 25, summary: 'Kết nối Wi-Fi và broker để gửi số đo dạng JSON.' },
  { id: 't3', productId: '5', title: 'Đọc nhiệt độ và độ ẩm với DHT22', level: 'Beginner', minutes: 15, summary: 'Đấu nối cảm biến, đọc số đo và xử lý lần đọc lỗi.' },
  { id: 't4', productId: '12', title: 'Hiển thị số đo trên màn hình OLED SSD1306', level: 'Beginner', minutes: 20, summary: 'Hiển thị văn bản và hình đơn giản qua I2C.' },
  { id: 't5', productId: '10', title: 'Mô phỏng khóa cửa với MFRC522 và relay', level: 'Intermediate', minutes: 40, summary: 'Đọc UID thẻ và điều khiển relay khi nhận thẻ hợp lệ.' },
  { id: 't6', productId: '4', title: 'Nhấp nháy LED bằng tác vụ FreeRTOS trên STM32 Nucleo', level: 'Intermediate', minutes: 30, summary: 'Tạo hai tác vụ trong CubeIDE và trao đổi dữ liệu qua hàng đợi.' },
];

// ---- users ----
const users = () => {
  const list = read('mqtt_mock_users', []);
  if (!list.length) {
    list.push({ id: 'u1', name: 'Người dùng mô phỏng', email: 'demo@mqtt.dev', password: 'demo1234', role: 'user' });
    write('mqtt_mock_users', list);
  }
  if (!list.some((u) => u.role === 'admin')) {
    list.push({ id: 'u0', name: 'Quản trị viên', email: 'admin@mqtt.dev', password: 'admin1234', role: 'admin' });
    write('mqtt_mock_users', list);
  }
  return list;
};
const publicUser = ({ password, ...u }) => u;
const tokenFor = (u) => `mock.${u.id}`;
function currentUser() {
  const u = users().find((x) => tokenFor(x) === getToken());
  if (!u) throw fail('Vui lòng đăng nhập', 401);
  return u;
}

export async function login(email, password) {
  await delay();
  const u = users().find((x) => x.email === email.trim().toLowerCase() && x.password === password);
  if (!u) throw fail('Email hoặc mật khẩu chưa đúng', 401);
  return { token: tokenFor(u), user: publicUser(u) };
}
export async function register({ name, email, password }) {
  await delay();
  const list = users();
  const mail = email.trim().toLowerCase();
  if (list.some((u) => u.email === mail)) throw fail('Email này đã được đăng ký', 409);
  const u = { id: `u${Date.now()}`, name, email: mail, password, role: 'user' };
  write('mqtt_mock_users', [...list, u]);
  return { token: tokenFor(u), user: publicUser(u) };
}
export async function me() {
  await delay(50);
  return publicUser(currentUser());
}

export async function updateProfile({ fullName, phone, shippingAddress }) {
  const user = currentUser();
  const updated = { ...user, name: fullName, phone: phone.replace(/[ .-]/g, ''), shippingAddress };
  if (!hasShippingProfile(updated)) throw fail('Hãy nhập họ tên, số điện thoại và địa chỉ nhận hàng.', 400);
  write('mqtt_mock_users', users().map((row) => row.id === user.id ? updated : row));
  return publicUser(updated);
}

// ---- products & tutorials ----
export async function listProducts({ q, category } = {}) {
  await delay();
  const term = (q || '').trim().toLowerCase();
  return products().filter(
    (p) =>
      (!category || p.category === category) &&
      (!term || `${p.name} ${p.description} ${p.category}`.toLowerCase().includes(term)),
  );
}
export async function getProduct(id) {
  await delay(80);
  const p = products().find((x) => x.id === String(id));
  if (!p) throw fail('Không tìm thấy sản phẩm', 404);
  return p;
}
export async function getTutorialsByProduct(productId) {
  await delay(80);
  return TUTORIALS.filter((t) => t.productId === String(productId));
}

// ---- sort / filter / paging (same contract as real.js) ----
const SORTS = {
  newest: (a, b) => (b.createdAt ?? 0) - (a.createdAt ?? 0), // seed products have no createdAt: keep their order
  'price-asc': (a, b) => a.price - b.price,
  'price-desc': (a, b) => b.price - a.price,
  name: (a, b) => a.name.localeCompare(b.name),
};
export async function searchProducts({ q, category, sort = 'newest', minPrice, maxPrice, inStock, page = 1, limit = 12 } = {}) {
  await delay();
  const term = (q || '').trim().toLowerCase();
  const list = products().filter(
    (p) =>
      (!category || p.category === category) &&
      (!term || `${p.name} ${p.sku ?? ''} ${p.description} ${p.category}`.toLowerCase().includes(term)) &&
      (minPrice === undefined || p.price >= minPrice) &&
      (maxPrice === undefined || p.price <= maxPrice) &&
      (!inStock || p.stock > 0),
  );
  list.sort(SORTS[sort] ?? SORTS.newest); // Array.prototype.sort is stable
  const total = list.length;
  const totalPages = Math.max(1, Math.ceil(total / limit));
  const current = Math.min(Math.max(1, page), totalPages);
  return {
    items: list.slice((current - 1) * limit, current * limit),
    pagination: { page: current, limit, total, totalPages },
  };
}

// slug = name so the category filter (which compares names) keeps working
export async function listCategories() {
  await delay(50);
  return CATEGORIES.map((name) => ({ id: name, name, slug: name }));
}

// ---- product admin ----
function requireAdmin() {
  if (currentUser().role !== 'admin') throw fail('Bạn cần quyền quản trị.', 403);
}
const fromForm = (f) => ({
  name: f.name.trim(),
  sku: f.sku.trim().toUpperCase(),
  description: f.description.trim(),
  price: Number(f.price),
  stock: Number(f.stock),
  imageUrl: f.imageUrl.trim() || null,
  category: f.categoryId || '',
});
export async function createProduct(form) {
  await delay(200);
  requireAdmin();
  const list = products();
  const data = fromForm(form);
  if (list.some((p) => p.sku === data.sku)) throw fail('Mã SKU đã được sử dụng.', 409);
  const product = { ...data, id: String(Date.now()), createdAt: Date.now() };
  saveProducts([product, ...list]);
  return product;
}
export async function updateProduct(id, form) {
  await delay(200);
  requireAdmin();
  const list = products();
  const index = list.findIndex((p) => p.id === String(id));
  if (index < 0) throw fail('Không tìm thấy sản phẩm.', 404);
  const data = fromForm(form);
  if (list.some((p) => p.sku === data.sku && p.id !== list[index].id)) throw fail('Mã SKU đã được sử dụng.', 409);
  list[index] = { ...list[index], ...data };
  saveProducts(list);
  return list[index];
}
export async function deleteProduct(id) {
  await delay(150);
  requireAdmin();
  const list = products();
  if (!list.some((p) => p.id === String(id))) throw fail('Không tìm thấy sản phẩm.', 404);
  saveProducts(list.filter((p) => p.id !== String(id)));
}

// ---- cart ----
const cartKey = () => `mqtt_mock_cart:${currentUser().id}`;
export async function getCart() {
  await delay(60);
  return read(cartKey(), [])
    .map((i) => ({ ...i, product: products().find((p) => p.id === i.productId) }))
    .filter((i) => i.product); // product may have been deleted by an admin
}
export async function addCartItem(productId, quantity = 1) {
  await delay(60);
  const key = cartKey();
  const cart = read(key, []);
  const existing = cart.find((i) => i.productId === String(productId));
  if (existing) existing.quantity += quantity;
  else cart.push({ id: `ci${Date.now()}`, productId: String(productId), quantity });
  write(key, cart);
}
export async function updateCartItem(itemId, quantity) {
  await delay(60);
  const key = cartKey();
  write(key, read(key, []).map((i) => (i.id === itemId ? { ...i, quantity } : i)));
}
export async function removeCartItem(itemId) {
  await delay(60);
  const key = cartKey();
  write(key, read(key, []).filter((i) => i.id !== itemId));
}

// ---- orders (mirrors order-service behaviour) ----
export async function createOrder({ paymentMethod = 'ONLINE' } = {}) {
  await delay(500);
  const user = currentUser();
  if (!hasShippingProfile(user)) throw fail('Hãy cập nhật hồ sơ trước khi đặt hàng.', 409);
  const cart = read(cartKey(), []);
  if (!cart.length) throw fail('Giỏ hàng đang trống');
  const items = cart.map((i) => {
    const p = products().find((x) => x.id === i.productId);
    if (!p) throw fail('Có sản phẩm trong giỏ đã ngừng bán', 409);
    if (p.stock < i.quantity) throw fail(`Không đủ tồn kho cho “${p.name}”`, 409);
    return { id: `oi${Math.random().toString(36).slice(2)}`, productId: p.id, productName: p.name, unitPrice: p.price, quantity: i.quantity };
  });
  const order = {
    id: crypto.randomUUID(),
    userId: user.id,
    status: paymentMethod === 'COD' ? 'AWAITING_APPROVAL' : 'PAID',
    paymentMethod,
    paymentStatus: paymentMethod === 'COD' ? 'PENDING' : 'SUCCESS',
    totalAmount: items.reduce((s, i) => s + i.unitPrice * i.quantity, 0),
    shippingName: user.name,
    shippingPhone: user.phone,
    shippingAddress: user.shippingAddress,
    items,
    createdAt: new Date().toISOString(),
  };
  write('mqtt_mock_orders', [order, ...read('mqtt_mock_orders', [])]);
  write(cartKey(), []);
  return order;
}
export async function listOrders() {
  await delay();
  const user = currentUser();
  return read('mqtt_mock_orders', []).filter((o) => o.userId === user.id);
}
export async function cancelOrder(id) {
  await delay();
  const user = currentUser();
  const orders = read('mqtt_mock_orders', []);
  const order = orders.find((o) => o.id === id && o.userId === user.id);
  if (!order) throw fail('Không tìm thấy đơn hàng', 404);
  if (!['PENDING', 'AWAITING_APPROVAL', 'PAYMENT_FAILED', 'PAID'].includes(order.status)) {
    throw fail(`Trạng thái hiện tại không cho phép hủy đơn`, 409);
  }
  order.status = 'CANCELLED';
  if (order.paymentMethod === 'COD') order.paymentStatus = 'CANCELLED';
  write('mqtt_mock_orders', orders);
  return order;
}
