import {
  createUser,
  findUserByEmail,
  validateUserCredentials,
  getUserById,
  updateUserProfile
} from '../services/user.service.js';
import { signToken } from '../utils/jwt.js';

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function isValidHttpUrl(value) {
  if (value === null || value === undefined || value === '') return true;
  if (typeof value !== 'string') return false;
  try {
    const parsed = new URL(value.trim());
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

function validationError(res, message) {
  return res.status(400).json({
    success: false,
    error: {
      code: 'VALIDATION_ERROR',
      message
    }
  });
}

export async function register(req, res) {
  const { fullName, email, password, phone, avatarUrl } = req.body ?? {};

  if (typeof fullName !== 'string' || !fullName.trim() || fullName.trim().length > 120 ||
      typeof email !== 'string' || typeof password !== 'string') {
    return validationError(res, 'fullName, email, and password are required');
  }

  const normalizedEmail = String(email).trim().toLowerCase();
  if (normalizedEmail.length > 255 || !EMAIL_REGEX.test(normalizedEmail)) {
    return validationError(res, 'email must be a valid email address');
  }
  if (password.length < 8 || Buffer.byteLength(password) > 72) {
    return validationError(res, 'password must be at least 8 characters and at most 72 bytes');
  }
  if (!isValidHttpUrl(avatarUrl) || avatarUrl?.length > 2048) {
    return validationError(res, 'avatarUrl must use http or https protocol');
  }

  if (phone != null && (typeof phone !== 'string' || phone.length > 30)) {
    return validationError(res, 'phone must be a string with at most 30 characters');
  }
  const existingUser = await findUserByEmail(normalizedEmail);

  if (existingUser) {
    return res.status(409).json({
      success: false,
      error: {
        code: 'USER_EXISTS',
        message: 'An account with this email already exists'
      }
    });
  }

  const user = await createUser({
    email: normalizedEmail,
    password,
    fullName,
    phone,
    avatarUrl
  });

  const token = signToken({
    sub: user.id,
    role: user.role
  });

  return res.status(201).json({
    success: true,
    data: {
      id: user.id,
      email: user.email,
      fullName: user.fullName,
      phone: user.phone,
      shippingAddress: user.shippingAddress,
      avatarUrl: user.avatarUrl,
      role: user.role,
      token
    }
  });
}

export async function login(req, res) {
  const { email, password } = req.body ?? {};

  if (typeof email !== 'string' || !email.trim() || email.trim().length > 255 ||
      typeof password !== 'string' || !password || password.length > 1024) {
    return validationError(res, 'email and password are required');
  }

  const user = await validateUserCredentials(email, password);

  if (!user) {
    return res.status(401).json({
      success: false,
      error: {
        code: 'INVALID_CREDENTIALS',
        message: 'Invalid email or password'
      }
    });
  }

  if (!user.isActive) {
    return res.status(403).json({
      success: false,
      error: {
        code: 'ACCOUNT_DISABLED',
        message: 'This account has been disabled'
      }
    });
  }

  const token = signToken({
    sub: user.id,
    role: user.role
  });

  return res.json({
    success: true,
    data: {
      id: user.id,
      email: user.email,
      fullName: user.fullName,
      phone: user.phone,
      shippingAddress: user.shippingAddress,
      avatarUrl: user.avatarUrl,
      role: user.role,
      token
    }
  });
}

export async function getMe(req, res) {
  const user = await getUserById(req.user.sub);

  if (!user) {
    return res.status(404).json({
      success: false,
      error: {
        code: 'USER_NOT_FOUND',
        message: 'User not found'
      }
    });
  }

  if (!user.isActive) {
    return res.status(403).json({
      success: false,
      error: {
        code: 'ACCOUNT_DISABLED',
        message: 'This account has been disabled'
      }
    });
  }

  return res.json({
    success: true,
    data: user
  });
}

export async function updateMe(req, res) {
  const { fullName, phone, avatarUrl, shippingAddress } = req.body ?? {};

  if (avatarUrl !== undefined && (!isValidHttpUrl(avatarUrl) || avatarUrl?.length > 2048)) {
    return validationError(res, 'avatarUrl must use http or https protocol');
  }

  if (fullName !== undefined && (typeof fullName !== 'string' || !fullName.trim() || fullName.trim().length > 120)) {
    return validationError(res, 'fullName must have between 1 and 120 characters');
  }
  const normalizedPhone = typeof phone === 'string' ? phone.trim().replace(/[ .-]/g, '') : phone;
  if (phone != null && (typeof normalizedPhone !== 'string' || !/^\+?\d{8,15}$/.test(normalizedPhone))) {
    return validationError(res, 'Số điện thoại phải có từ 8 đến 15 chữ số.');
  }
  if (shippingAddress != null && (typeof shippingAddress !== 'string' ||
      shippingAddress.trim().length < 5 || shippingAddress.trim().length > 255)) {
    return validationError(res, 'Địa chỉ nhận hàng phải có từ 5 đến 255 ký tự.');
  }
  const existing = await getUserById(req.user.sub);
  if (!existing) {
    return res.status(404).json({
      success: false,
      error: {
        code: 'USER_NOT_FOUND',
        message: 'User not found'
      }
    });
  }
  if (!existing.isActive) {
    return res.status(403).json({
      success: false,
      error: {
        code: 'ACCOUNT_DISABLED',
        message: 'This account has been disabled'
      }
    });
  }

  const user = await updateUserProfile(req.user.sub, {
    ...(fullName ? { fullName: String(fullName).trim() } : {}),
    ...(phone !== undefined ? { phone: normalizedPhone } : {}),
    ...(shippingAddress !== undefined ? { shippingAddress: shippingAddress?.trim() ?? null } : {}),
    ...(avatarUrl !== undefined ? { avatarUrl } : {})
  });

  return res.json({
    success: true,
    data: user
  });
}
