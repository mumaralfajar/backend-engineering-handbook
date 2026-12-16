import assert from 'node:assert/strict';
import test from 'node:test';

function escapeHtml(raw: string): string {
  return raw.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');
}

export function renderBookingEmail(customerName: string, bookingCode: string) {
  const safeName = escapeHtml(customerName);
  return {
    subject: `Konfirmasi Booking ${bookingCode}`,
    html: `<p>Halo <strong>${safeName}</strong>, booking ${escapeHtml(bookingCode)} aktif.</p>`,
    text: `Halo ${customerName}, booking ${bookingCode} aktif.`,
  };
}

test('renderBookingEmail melakukan HTML escape untuk mencegah XSS pada email', () => {
  const mail = renderBookingEmail('<script>alert(1)</script>', 'MLT-1');
  assert.equal(mail.html.includes('<script>'), false);
  assert.ok(mail.html.includes('&lt;script&gt;'));
});
