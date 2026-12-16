export function hasShippingProfile(user) {
  const phone = user?.phone?.trim().replace(/[ .-]/g, '');
  return Boolean(user?.name?.trim() && /^\+?\d{8,15}$/.test(phone ?? '') && user?.shippingAddress?.trim().length >= 5);
}
