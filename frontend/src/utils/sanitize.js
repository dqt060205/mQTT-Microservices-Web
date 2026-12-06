import DOMPurify from 'dompurify';

/**
 * Làm sạch chuỗi nhập liệu bằng DOMPurify (loại bỏ toàn bộ HTML/script tags)
 * giúp phòng chống XSS ngay cả trước khi gửi lên backend hoặc render.
 */
export function sanitizeText(value) {
  if (value === null || value === undefined) return '';
  return DOMPurify.sanitize(String(value), {
    ALLOWED_TAGS: [],
    ALLOWED_ATTR: [],
  }).trim();
}

/**
 * Chỉ cho phép URL sử dụng giao thức http:// hoặc https://
 * nhằm chặn lỗ hổng XSS qua liên kết javascript: hoặc data:.
 */
export function safeHttpUrl(url) {
  if (!url || typeof url !== 'string') return null;
  const cleaned = sanitizeText(url);
  if (!cleaned) return null;
  try {
    const parsed = new URL(cleaned);
    if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
      return parsed.toString();
    }
  } catch {
    return null;
  }
  return null;
}
