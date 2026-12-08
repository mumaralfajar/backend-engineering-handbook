// File: solusi/latihan-1/src/inspect.js
// Membaca isi JWT TANPA memverifikasi. Hasilnya tidak boleh dipakai untuk keputusan apa pun.
export function inspectJwt(token) {
  const parts = String(token).split('.');
  if (parts.length !== 3) throw new Error('bukan JWT: harus tiga bagian');
  const [header, payload] = parts
    .slice(0, 2)
    .map((part) => JSON.parse(Buffer.from(part, 'base64url').toString('utf8')));
  return { header, payload, verified: false };
}
