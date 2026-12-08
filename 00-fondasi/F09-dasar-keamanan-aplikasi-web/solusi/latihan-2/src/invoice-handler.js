// File: solusi/latihan-2/src/invoice-handler.js
import { canViewInvoice } from '../../../kode/src/access.js';

export function getInvoice(invoices, user, invoiceId) {
  if (!user) return { status: 401, body: { message: 'silakan login' } };
  const invoice = invoices.get(invoiceId);
  // "Tidak ada" dan "bukan milik Anda" dijawab sama, agar ID valid tidak bisa ditebak.
  if (!canViewInvoice(user, invoice)) {
    return { status: 404, body: { message: 'invoice tidak ditemukan' } };
  }
  return { status: 200, body: invoice };
}
