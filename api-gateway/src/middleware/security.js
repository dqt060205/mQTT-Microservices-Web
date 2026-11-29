/**
 * Chặn client bên ngoài gọi trực tiếp POST /api/payments qua Gateway.
 * Thanh toán chỉ được phép khởi tạo nội bộ từ order-service trong mạng Docker backend.
 */
export function blockPublicPaymentCreate(req, res, next) {
  if (req.method === 'POST' && (req.path === '/api/payments' || req.path === '/payments')) {
    const message = 'Không thể khởi tạo thanh toán trực tiếp qua cổng công khai. Vui lòng đặt hàng qua /api/orders.';
    return res.status(403).json({
      success: false,
      message,
      error: {
        code: 'PAYMENT_CREATION_FORBIDDEN',
        message,
      },
    });
  }
  next();
}
