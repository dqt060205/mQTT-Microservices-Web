export const ORDER_LABELS = {
  PENDING: 'Chờ xử lý thanh toán',
  AWAITING_APPROVAL: 'COD chờ duyệt',
  PAID: 'Chờ duyệt',
  PAYMENT_FAILED: 'Thanh toán lỗi',
  APPROVED: 'Đã duyệt',
  PROCESSING: 'Đang xử lý',
  SHIPPED: 'Đang giao mô phỏng',
  DELIVERED: 'Hoàn thành',
  REJECTED: 'Đã từ chối',
  CANCELLED: 'Đã hủy',
};

export const PAYMENT_LABELS = {
  PENDING: 'Chờ kết quả', SUCCESS: 'Thành công', FAILED: 'Thất bại',
  REFUNDED: 'Đã hoàn tiền mô phỏng', UNKNOWN: 'Chưa xác minh', CANCELLED: 'Đã hủy thu tiền',
};

export function paymentLabel(order) {
  if (order.paymentMethod === 'COD' && order.paymentStatus === 'PENDING') return 'COD · Chưa thu tiền';
  return PAYMENT_LABELS[order.paymentStatus] ?? '—';
}

const sandboxOrigins = new Set(['https://sandbox.vnpayment.vn', 'https://sandbox.vnpaytest.vn']);

export function sandboxCheckoutUrl(value) {
  if (!value) return null;
  try {
    const url = new URL(value);
    if (sandboxOrigins.has(url.origin) && url.pathname === '/paymentv2/vpcpay.html' &&
        !url.username && !url.password) return url.href;
  } catch {
    return null;
  }
  return null;
}
