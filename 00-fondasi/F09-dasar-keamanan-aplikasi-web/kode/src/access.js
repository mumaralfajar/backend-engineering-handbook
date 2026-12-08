// File: kode/src/access.js
// Aturan authorization: ditolak, kecuali ada aturan yang jelas mengizinkan (deny by default).
export function canViewInvoice(user, invoice) {
  if (!user || !invoice) return false;
  if (user.tenantId !== invoice.tenantId) return false;
  if (user.role === 'finance') return true;
  return user.role === 'customer' && invoice.ownerId === user.id;
}
