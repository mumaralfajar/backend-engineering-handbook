// File: kode/src/angka.mjs

// Satu byte = 8 bit, jadi selalu ditampilkan 8 digit biner.
export function toBinary(byte) {
  return byte.toString(2).padStart(8, '0');
}

// Satu byte = tepat 2 digit heksadesimal.
export function toHex(byte) {
  return byte.toString(16).toUpperCase().padStart(2, '0');
}
