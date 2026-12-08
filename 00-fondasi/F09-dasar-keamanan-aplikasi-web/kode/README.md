# Kode · Modul F09 · Dasar keamanan aplikasi web

Project contoh untuk [materi modul ini](../README.md). Semua demo bersifat defensif, berjalan di komputer Anda sendiri, dan memakai data fiktif.

> [!CAUTION]
> **Keamanan:** `src/jwt.js` dan `src/session.js` ditulis untuk belajar, bukan untuk dipakai di aplikasi nyata. Function berawalan `bad` di `src/anti-patterns.js` dan function `findByEmailUnsafe` sengaja salah.

## Prasyarat

| Kebutuhan | Versi | Cek dengan |
|---|---|---|
| Node.js | 26.x (minimal 24.7 untuk Argon2 bawaan) | `node --version` |
| Koneksi internet (hanya untuk `tls-info.js`) | - | - |

Tidak perlu `npm install`, Docker, atau service dari `infra/`.

## Menjalankan

Dari folder `kode/`:

```powershell
node src/demo.js
node src/tls-info.js example.com
```

Untuk contoh secret management:

```powershell
Copy-Item .env.example .env
node --env-file=.env src/check-config.js
```

Perintah terakhir sengaja gagal selama `.env` masih berisi placeholder. Cara mengisinya ada di materi, Praktik langkah 4.

## Menguji

```powershell
node --test
```

Hasil yang diharapkan (hanya baris ringkasan):

```text
ℹ tests 25
ℹ suites 0
ℹ pass 25
ℹ fail 0
```

## Struktur

```text
kode/
├── .env.example
├── .gitignore
├── package.json
├── src/
│   ├── password.js       # hashing password: Argon2id, cadangan scrypt
│   ├── hmac.js           # integritas pesan dengan secret bersama
│   ├── aes-gcm.js        # encryption simetris
│   ├── asymmetric.js     # RSA-OAEP dan Ed25519
│   ├── jwt.js            # sign/verify HS256 (belajar)
│   ├── session.js        # session di sisi server
│   ├── access.js         # aturan authorization
│   ├── user-search.js    # SQL injection vs query berparameter
│   ├── config.js         # validasi secret saat start
│   ├── check-config.js
│   ├── tls-info.js
│   ├── demo.js
│   └── anti-patterns.js
└── test/
```

## Versi dependency

Tidak ada dependency pihak ketiga. Hanya modul bawaan Node.js: `node:crypto`, `node:sqlite` (stability 1.2, release candidate di Node.js 26), `node:tls`, dan `node:test`.
