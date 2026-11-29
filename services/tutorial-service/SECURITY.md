# Nâng cấp Bảo mật — `services/tutorial-service`

1. **Ghim thuật toán JWT `HS256`** (`src/middlewares/auth.js`): Truyền `{ algorithms: ['HS256'] }` vào `jwt.verify` để từ chối token giả mạo không ký (`alg: none`).
