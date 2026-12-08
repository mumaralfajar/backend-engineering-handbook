// File: kode/src/config.js
const PLACEHOLDER = 'ganti-dengan-secret-anda';

// Gagal saat start lebih baik daripada berjalan dengan secret kosong atau bawaan.
export function requireSecret(env, name) {
  const value = env[name];
  if (!value || value === PLACEHOLDER || Buffer.byteLength(value) < 32) {
    throw new Error(`Environment variable ${name} wajib diisi secret acak minimal 32 byte`);
  }
  return value;
}
