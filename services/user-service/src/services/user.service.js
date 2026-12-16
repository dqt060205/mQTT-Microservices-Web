import prisma from '../config/prisma.js';
import { hashPassword, comparePassword } from '../utils/password.js';

// Chỉ lấy các trường công khai, tuyệt đối không trả passwordHash về client
export const SAFE_USER_SELECT = {
  id: true,
  email: true,
  fullName: true,
  phone: true,
  shippingAddress: true,
  avatarUrl: true,
  role: true,
  isActive: true,
  createdAt: true,
  updatedAt: true
};

export async function findUserByEmail(email) {
  return prisma.user.findUnique({
    where: { email: String(email).trim().toLowerCase() }
  });
}

export async function createUser({ email, password, fullName, phone, avatarUrl }) {
  const passwordHash = await hashPassword(password);

  return prisma.user.create({
    data: {
      email: String(email).trim().toLowerCase(),
      passwordHash,
      fullName: String(fullName).trim(),
      phone: phone ?? null,
      avatarUrl: avatarUrl ?? null
    },
    select: SAFE_USER_SELECT
  });
}

export async function validateUserCredentials(email, password) {
  const user = await prisma.user.findUnique({
    where: { email: String(email).trim().toLowerCase() }
  });

  if (!user) {
    return null;
  }

  const isValid = await comparePassword(password, user.passwordHash);
  if (!isValid) {
    return null;
  }

  const { passwordHash: _removed, ...safeUser } = user;
  return safeUser;
}

export async function getUserById(id) {
  return prisma.user.findUnique({
    where: { id },
    select: SAFE_USER_SELECT
  });
}

export async function updateUserProfile(id, data) {
  return prisma.user.update({
    where: { id },
    data,
    select: SAFE_USER_SELECT
  });
}
