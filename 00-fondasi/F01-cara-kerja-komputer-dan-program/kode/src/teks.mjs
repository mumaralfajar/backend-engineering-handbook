// File: kode/src/teks.mjs
import { toHex } from './angka.mjs';

// Rincian setiap karakter (code point) dan byte UTF-8-nya.
export function rincianUtf8(teks) {
  const encoder = new TextEncoder();
  return Array.from(teks, (karakter) => ({
    karakter,
    codePoint: 'U+' + karakter.codePointAt(0).toString(16).toUpperCase().padStart(4, '0'),
    byte: Array.from(encoder.encode(karakter), toHex).join(' '),
  }));
}

export function ukuranByte(teks) {
  return Buffer.byteLength(teks, 'utf8');
}
