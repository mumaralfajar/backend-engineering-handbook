// File: solusi/latihan-2/utf8.mjs

// Mengikuti tabel UTF-8 di RFC 3629.
export function encodeCodePoint(cp) {
  if (!Number.isInteger(cp) || cp < 0 || cp > 0x10ffff || (cp >= 0xd800 && cp <= 0xdfff)) {
    throw new RangeError('bukan code point yang bisa di-encode');
  }
  // Byte lanjutan: awalan 10, diikuti 6 bit dari code point.
  const lanjutan = (geser) => 0b10000000 | ((cp >> geser) & 0b00111111);

  if (cp <= 0x7f) return [cp];
  if (cp <= 0x7ff) return [0b11000000 | (cp >> 6), lanjutan(0)];
  if (cp <= 0xffff) return [0b11100000 | (cp >> 12), lanjutan(6), lanjutan(0)];
  return [0b11110000 | (cp >> 18), lanjutan(12), lanjutan(6), lanjutan(0)];
}
