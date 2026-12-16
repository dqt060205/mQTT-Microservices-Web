#!/usr/bin/env node
// Loads the catalog into a running mQTT through its PUBLIC REST API (so it works the same against
// http://localhost:8081 and your real domain). Needs the ADMIN account created by the seed.
//
//   node tools/import-catalog.mjs --api http://localhost:8081/api --email admin@example.com
//   node tools/import-catalog.mjs --api https://shop.example.com/api --email you@x.com --only products --dry-run
//
// Password: --password, or the IMPORT_ADMIN_PASSWORD env var, or you are asked for it.
// Re-running is safe: products are matched by SKU, tutorials by slug (existing ones are updated).
//
// Needs Node 18+. No npm packages.
import fs from 'node:fs/promises';
import path from 'node:path';
import readline from 'node:readline/promises';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const args = process.argv.slice(2);
const flag = (n) => args.includes(`--${n}`);
const opt = (n, d) => { const i = args.indexOf(`--${n}`); return i >= 0 && args[i + 1] ? args[i + 1] : d; };

const API = opt('api', 'http://localhost:8081/api').replace(/\/+$/, '');
const EMAIL = opt('email', process.env.IMPORT_ADMIN_EMAIL || '');
const ONLY = opt('only', 'all'); // all | products | tutorials
const DRY = flag('dry-run');
const SKU_FILTER = new Set(opt('skus', '').split(',').map((value) => value.trim().toUpperCase()).filter(Boolean));

const CATEGORY_INFO = {
  Boards: 'Bo mạch phát triển: ESP32, Arduino, STM32, Raspberry Pi Pico.',
  Sensors: 'Cảm biến nhiệt độ, độ ẩm, khí, chuyển động, khoảng cách, ánh sáng.',
  Wireless: 'Module không dây: LoRa, RFID, NRF24, Bluetooth.',
  Actuators: 'Relay, servo, động cơ, bơm và các cơ cấu chấp hành.',
  Displays: 'Màn hình OLED, LCD, LED 7 đoạn, TFT.',
  Accessories: 'Breadboard, dây nối, LED, điện trở và phụ kiện.',
  'Điện trở': 'Điện trở xuyên lỗ dùng để hạn dòng, phân áp và kéo mức tín hiệu.',
  'Cuộn cảm': 'Cuộn cảm cho các mạch lọc và thí nghiệm điện tử.',
  'Tụ điện': 'Tụ gốm và tụ hóa dùng để lọc nguồn và tín hiệu.',
};

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// ---- tiny CSV parser (quotes, commas, newlines inside quotes, CRLF) ----
function parseCsv(text) {
  const rows = []; let row = []; let cell = ''; let q = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) {
      if (c === '"' && text[i + 1] === '"') { cell += '"'; i++; }
      else if (c === '"') q = false;
      else cell += c;
    } else if (c === '"') q = true;
    else if (c === ',') { row.push(cell); cell = ''; }
    else if (c === '\n') { row.push(cell); rows.push(row); row = []; cell = ''; }
    else if (c !== '\r') cell += c;
  }
  if (cell !== '' || row.length) { row.push(cell); rows.push(row); }
  const [head, ...body] = rows.filter((r) => r.some((x) => x.trim() !== ''));
  return body.map((r) => Object.fromEntries(head.map((h, i) => [h.trim(), (r[i] ?? '').trim()])));
}

let token = '';
async function request(method, route, body, { auth = true, retries = 3 } = {}) {
  for (let attempt = 0; ; attempt++) {
    const headers = { 'Content-Type': 'application/json' };
    if (auth && token) headers.Authorization = `Bearer ${token}`;
    const res = await fetch(`${API}${route}`, { method, headers, body: body ? JSON.stringify(body) : undefined });
    if (res.status === 429 && attempt < retries) {
      const wait = Number(res.headers.get('retry-after')) || 15;
      console.log(`  rate limited, waiting ${wait}s...`);
      await sleep(wait * 1000);
      continue;
    }
    const data = res.status === 204 ? null : await res.json().catch(() => null);
    if (!res.ok) {
      const msg = data?.message || data?.error?.message || (typeof data?.error === 'string' ? data.error : '') || res.statusText;
      const detail = Array.isArray(data?.details) ? ` (${data.details.map((d) => `${d.path}: ${d.message}`).join('; ')})` : '';
      const err = new Error(`${method} ${route} -> ${res.status} ${msg}${detail}`);
      err.status = res.status;
      throw err;
    }
    return data;
  }
}
const toList = (d) => (Array.isArray(d) ? d : d?.items ?? d?.data ?? []);

async function login() {
  let password = opt('password', process.env.IMPORT_ADMIN_PASSWORD || '');
  if (!password) {
    const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
    password = await rl.question(`Password for ${EMAIL}: `);
    rl.close();
  }
  const data = await request('POST', '/users/login', { email: EMAIL, password }, { auth: false });
  const payload = data?.data ?? data;
  token = payload?.token;
  if (!token) throw new Error('Login worked but no token was returned');
  if (String(payload?.role || payload?.user?.role || 'ADMIN').toUpperCase() !== 'ADMIN') {
    throw new Error(`${EMAIL} is not an ADMIN account`);
  }
}

async function importProducts() {
  const catalog = parseCsv(await fs.readFile(path.join(ROOT, 'catalog', 'products.csv'), 'utf8'));
  const rows = SKU_FILTER.size ? catalog.filter((row) => SKU_FILTER.has(row.sku.toUpperCase())) : catalog;
  if (SKU_FILTER.size && rows.length !== SKU_FILTER.size) throw new Error('Danh sách SKU có mã không tồn tại trong catalog.');
  console.log(`\nProducts: ${rows.length} rows`);

  // categories
  const categories = new Map(toList(await request('GET', '/categories?limit=100', null, { auth: false })).map((c) => [c.name.toLowerCase(), c]));
  for (const name of [...new Set(rows.map((r) => r.category))]) {
    if (categories.has(name.toLowerCase())) continue;
    console.log(`  + category ${name}`);
    if (DRY) { categories.set(name.toLowerCase(), { id: `dry-${name}`, name }); continue; }
    categories.set(name.toLowerCase(), await request('POST', '/categories', { name, description: CATEGORY_INFO[name] || null }));
    await sleep(120);
  }

  // existing products by SKU
  const bySku = new Map();
  for (let page = 1; ; page++) {
    const data = await request('GET', `/products?page=${page}&limit=100`, null, { auth: false });
    const items = toList(data);
    items.forEach((p) => bySku.set(String(p.sku).toUpperCase(), p));
    if (page >= (data?.pagination?.totalPages || 1) || !items.length) break;
  }

  const ids = new Map(); // sku -> product id (used by the tutorials step)
  let created = 0; let updated = 0;
  for (const r of rows) {
    const payload = {
      name: r.name, sku: r.sku, description: r.description,
      price: Number(r.price_vnd), stock: Number(r.stock),
      imageUrl: r.image_url || null, categoryId: categories.get(r.category.toLowerCase()).id,
    };
    if (!Number.isFinite(payload.price) || payload.price <= 0) throw new Error(`Bad price for ${r.sku}`);
    const existing = bySku.get(r.sku.toUpperCase());
    if (DRY) { console.log(`  ${existing ? '~' : '+'} ${r.sku}`); ids.set(r.sku, existing?.id || `dry-${r.sku}`); continue; }
    if (existing) {
      const { stock: _initialStock, ...details } = payload;
      if (!details.imageUrl || existing.imageUrl?.startsWith('/api/products/')) delete details.imageUrl;
      const p = await request('PATCH', `/products/${existing.id}`, details);
      ids.set(r.sku, p.id || existing.id); updated++;
    } else {
      const p = await request('POST', '/products', payload);
      ids.set(r.sku, p.id); created++;
    }
    await sleep(120);
  }
  console.log(`  products created: ${created}, updated: ${updated}${DRY ? ' (dry run)' : ''}`);
  return ids;
}

async function importTutorials(skuToId) {
  const topics = JSON.parse(await fs.readFile(path.join(ROOT, 'catalog', 'tutorial-topics.json'), 'utf8'));
  let generated = [];
  try { generated = JSON.parse(await fs.readFile(path.join(ROOT, 'catalog', 'tutorials.generated.json'), 'utf8')); }
  catch (error) {
    if (error.code !== 'ENOENT') throw error;
    console.log('\nNo YouTube API results yet. Existing video and thumbnail fields will be kept.');
  }
  const videos = new Map(generated.map((g) => [g.slug, g]));

  if (!skuToId) {
    skuToId = new Map();
    for (let page = 1; ; page++) {
      const data = await request('GET', `/products?page=${page}&limit=100`, null, { auth: false });
      const items = toList(data);
      items.forEach((p) => skuToId.set(p.sku, p.id));
      if (page >= (data?.pagination?.totalPages || 1) || !items.length) break;
    }
  }

  console.log(`\nTutorials: ${topics.length} topics`);
  let created = 0; let updated = 0;
  for (const t of topics) {
    const g = videos.get(t.slug);
    const selectedVideo = g && g.chosen != null ? g.candidates[g.chosen] : null;
    let existing = null;
    try { existing = await request('GET', `/tutorials/slug/${encodeURIComponent(t.slug)}`, null, { auth: false }); }
    catch (e) { if (e.status !== 404) throw e; }
    const v = selectedVideo || (!existing?.videoUrl ? t.video : null);
    const payload = {
      title: t.title, slug: t.slug, excerpt: t.excerpt, content: t.content,
      category: t.category, difficulty: t.difficulty, readTime: t.readTime,
      productId: skuToId.get(t.productSku) && !String(skuToId.get(t.productSku)).startsWith('dry-') ? skuToId.get(t.productSku) : null,
      materials: t.materials.map((material) => {
        const productId = skuToId.get(material.sku);
        return { ...material, ...(productId && !productId.startsWith('dry-') ? { productId } : {}) };
      }),
      ...(v && { videoUrl: v.url, imageUrl: v.thumbnail, authorName: v.channel?.slice(0, 120) || 'mQTT' }),
      isPublished: true,
    };
    const tag = `${t.slug}${v || existing?.videoUrl ? '' : '  (no video)'}`;
    if (DRY) { console.log(`  ${existing ? '~' : '+'} ${tag}`); continue; }
    if (existing) { await request('PATCH', `/tutorials/${existing.id}`, payload); updated++; }
    else { await request('POST', '/tutorials', { authorName: 'mQTT', ...payload }); created++; }
    console.log(`  ${existing ? '~' : '+'} ${tag}`);
    await sleep(120);
  }
  console.log(`  tutorials created: ${created}, updated: ${updated}${DRY ? ' (dry run)' : ''}`);
}

if (!EMAIL || (SKU_FILTER.size && ONLY !== 'products')) {
  console.error('Cách dùng: node tools/import-catalog.mjs --api <url>/api --email <email quản trị> [--only products|tutorials] [--dry-run]. Dùng --skus <sku1,sku2> cùng --only products.');
  process.exit(1);
}
try {
  console.log(`Importing into ${API} as ${EMAIL}${DRY ? ' (DRY RUN - nothing is written)' : ''}`);
  await login();
  let ids = null;
  if (ONLY === 'all' || ONLY === 'products') ids = await importProducts();
  if (ONLY === 'all' || ONLY === 'tutorials') await importTutorials(ids);
  console.log('\nDone.');
} catch (err) {
  console.error(`\nFailed: ${err.message}`);
  process.exit(1);
}
