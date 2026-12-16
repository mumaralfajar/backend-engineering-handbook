import assert from 'node:assert/strict';
import test from 'node:test';

export function validateUploadMagicBytes(mime: string, buf: Buffer, maxBytes = 1024 * 1024): boolean {
  if (buf.length === 0 || buf.length > maxBytes) return false;
  if (mime === 'image/png') {
    return buf.subarray(0, 4).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47]));
  }
  if (mime === 'application/pdf') {
    return buf.subarray(0, 5).toString('ascii') === '%PDF-';
  }
  return false;
}

test('validateUploadMagicBytes memeriksa header byte asli PNG/PDF', () => {
  assert.equal(validateUploadMagicBytes('application/pdf', Buffer.from('%PDF-1.7')), true);
  assert.equal(validateUploadMagicBytes('application/pdf', Buffer.from('<html>')), false);
  assert.equal(validateUploadMagicBytes('image/png', Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d])), true);
});
