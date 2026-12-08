// File: kode/src/user-search.js
// Simulasi aman: database SQLite di memory, semua datanya fiktif.
import * as sqlite from 'node:sqlite';

// DatabaseSync adalah nama lama (alias yang sudah deprecated) untuk Database.
const Database = sqlite.Database ?? sqlite.DatabaseSync;

export function createDemoDatabase() {
  const db = new Database(':memory:');
  db.exec(`
    CREATE TABLE users (id INTEGER PRIMARY KEY, email TEXT NOT NULL, role TEXT NOT NULL);
    INSERT INTO users (email, role) VALUES
      ('sari@example.com', 'customer'),
      ('budi@example.com', 'customer'),
      ('admin@example.com', 'admin');
  `);
  return db;
}

// SALAH: input pengguna menjadi bagian dari teks SQL. Hanya untuk demonstrasi.
export function findByEmailUnsafe(db, email) {
  return db.prepare(`SELECT id, email, role FROM users WHERE email = '${email}'`).all();
}

// BENAR: SQL tetap, input dikirim terpisah sebagai parameter.
export function findByEmail(db, email) {
  return db.prepare('SELECT id, email, role FROM users WHERE email = ?').all(email);
}

// Nama kolom tidak bisa menjadi parameter, jadi pakai allowlist.
const SORT_COLUMNS = new Map([
  ['email', 'email'],
  ['role', 'role'],
]);

export function listUsers(db, sortBy) {
  const column = SORT_COLUMNS.get(sortBy);
  if (!column) throw new Error('kolom sort tidak diizinkan');
  return db.prepare(`SELECT id, email, role FROM users ORDER BY ${column}`).all();
}
