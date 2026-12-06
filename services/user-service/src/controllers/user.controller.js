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

  if (!fullName || !email || !password) {
    return validationError(res, 'fullName, email, and password are required');
  }

  const normalizedEmail = String(email).trim().toLowerCase();
  if (!EMAIL_REGEX.test(normalizedEmail)) {
    return validationError(res, 'email must be a valid email address');
  }
  if (String(password).length < 8) {
    return validationError(res, 'password must be at least 8 characters');
  }
  if (!isValidHttpUrl(avatarUrl)) {
    return validationError(res, 'avatarUrl must use http or https protocol');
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
      avatarUrl: user.avatarUrl,
      role: user.role,
      token
    }
  });
}

export async function login(req, res) {
  const { email, password } = req.body ?? {};

  if (!email || !password) {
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
  const { fullName, phone, avatarUrl } = req.body ?? {};

  if (avatarUrl !== undefined && !isValidHttpUrl(avatarUrl)) {
    return validationError(res, 'avatarUrl must use http or https protocol');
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
    ...(phone !== undefined ? { phone } : {}),
    ...(avatarUrl !== undefined ? { avatarUrl } : {})
  });

  return res.json({
    success: true,
    data: user
  });
}
