const vnd = new Intl.NumberFormat('vi-VN', { style: 'currency', currency: 'VND', maximumFractionDigits: 0 });
export const formatPrice = (n) => vnd.format(Number(n) || 0);

export const formatDate = (iso) =>
  new Date(iso).toLocaleDateString('vi-VN', { day: 'numeric', month: 'long', year: 'numeric' });

export const CATEGORIES = ['Boards', 'Sensors', 'Wireless', 'Actuators', 'Displays', 'Accessories'];

const CATEGORY_LABELS = {
  boards: 'Bo mạch', sensors: 'Cảm biến', wireless: 'Kết nối không dây',
  actuators: 'Cơ cấu chấp hành', displays: 'Màn hình', accessories: 'Phụ kiện',
};
export const categoryLabel = (name = '') => {
  const key = name.toLowerCase();
  return Object.hasOwn(CATEGORY_LABELS, key) ? CATEGORY_LABELS[key] : name;
};

const DIFFICULTY_LABELS = { Beginner: 'Cơ bản', Intermediate: 'Trung cấp', Advanced: 'Nâng cao' };
export const difficultyLabel = (level) => Object.hasOwn(DIFFICULTY_LABELS, level) ? DIFFICULTY_LABELS[level] : level;

const EMOJI = { Boards: '🖥️', Sensors: '🌡️', Wireless: '📡', Actuators: '⚙️', Displays: '📺', Accessories: '🔌' };
export const categoryOf = (p) => p?.category?.name ?? p?.category ?? '';
export const emojiOf = (p) => EMOJI[categoryOf(p)] ?? '📦';

export const stars = (r) => '★'.repeat(Math.round(r)) + '☆'.repeat(5 - Math.round(r));
