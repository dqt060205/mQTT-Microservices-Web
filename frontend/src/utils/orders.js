export const ORDER_LABELS = {
  PENDING: 'Chờ xử lý thanh toán',
  AWAITING_APPROVAL: 'Chờ duyệt, chưa thanh toán',
  PAID: 'Chờ duyệt, đã thanh toán',
  PAYMENT_FAILED: 'Thanh toán lỗi',
  APPROVED: 'Đã duyệt',
  PROCESSING: 'Đang xử lý',
  SHIPPED: 'Đang giao mô phỏng',
  DELIVERED: 'Hoàn thành',
  REJECTED: 'Đã từ chối',
  CANCELLED: 'Đã hủy',
};

const PAYMENT_LABELS = {
  PENDING: 'Chưa thanh toán', SUCCESS: 'Đã thanh toán', FAILED: 'Thất bại',
  REFUNDED: 'Đã hoàn tiền mô phỏng', UNKNOWN: 'Chưa xác minh', CANCELLED: 'Đã hủy thu tiền',
};

export function paymentLabel(order) {
  return PAYMENT_LABELS[order.paymentStatus] ?? '—';
}

const SHIPPING_PHASES = {
  AWAITING_APPROVAL: 'Chờ duyệt đơn',
  PAID: 'Chờ duyệt đơn',
  APPROVED: 'Chuẩn bị giao',
  PROCESSING: 'Chuẩn bị giao',
  PAYMENT_FAILED: 'Tạm dừng',
  CANCELLED: 'Đã hủy',
  REJECTED: 'Đơn bị từ chối',
};

export function shippingLabel(order) {
  if (order.shippingStatus === 'DELIVERED') return 'Đã giao';
  if (order.shippingStatus === 'SHIPPED') return 'Đang giao';
  return SHIPPING_PHASES[order.status] ?? 'Chưa giao';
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

export function openSandboxWindow() {
  const popup = window.open('about:blank', '_blank', 'popup,width=820,height=760');
  if (popup) {
    popup.opener = null;
    popup.document.title = 'VNPAY Sandbox';
    popup.document.documentElement.lang = 'vi';
    popup.document.body.textContent = 'Đang mở cổng thanh toán thử nghiệm…';
  }
  return popup;
}
