# Kode · F01 · Cara kerja komputer & program

Project contoh untuk [materi modul ini](../README.md).

## Prasyarat

| Kebutuhan | Versi | Cek dengan |
|---|---|---|
| Node.js | 26.x | `node --version` |
| PowerShell | 7.x (disarankan) | `$PSVersionTable.PSVersion` |

Tidak perlu Docker, service dari `infra/`, atau `npm install`.

## Menjalankan

Dari folder `kode/`, jalankan demo satu per satu:

```powershell
node src/demo-angka.mjs      # bit, byte, biner, heksadesimal
node src/demo-teks.mjs       # ASCII dan UTF-8
node src/demo-memory.mjs     # reference, stack, pemakaian memory
node src/demo-thread.mjs     # main thread vs worker thread
node src/demo-race.mjs       # race condition pada memory bersama
node src/demo-jit.mjs        # waktu hitung dengan JIT
node --jitless src/demo-jit.mjs   # waktu hitung tanpa JIT
node --print-bytecode --print-bytecode-filter=tambah src/demo-bytecode.mjs
```

## Menguji

```powershell
node --test
```

Hasil yang diharapkan (bagian ringkasan):

```text
ℹ tests 8
ℹ pass 8
ℹ fail 0
```

## Struktur

```text
kode/
├── package.json
├── src/
│   ├── angka.mjs, demo-angka.mjs
│   ├── teks.mjs, demo-teks.mjs
│   ├── demo-memory.mjs
│   ├── prima.mjs, worker-prima.mjs, jalankan-di-worker.mjs, demo-thread.mjs
│   ├── counter.mjs, worker-counter.mjs, demo-race.mjs
│   ├── demo-jit.mjs, demo-bytecode.mjs
│   └── kesalahan.mjs
└── test/
    ├── angka-teks.test.mjs
    ├── thread.test.mjs
    └── kesalahan.test.mjs
```

## Versi dependency

Tidak ada package pihak ketiga. Semua yang dipakai adalah modul bawaan Node.js (`node:test`, `node:assert`, `node:worker_threads`, `node:events`, `node:string_decoder`). Diuji dengan Node.js 26.13.0.
