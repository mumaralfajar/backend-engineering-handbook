# Solusi · Latihan 1 · Evaluator RBAC Fail-Closed

Jawaban untuk Latihan 1 pada [materi modul ini](../../README.md).

## Menjalankan & menguji

```powershell
node --test .\role-matrix.test.ts
```

## Kenapa solusinya begini

- Evaluator menerapkan prinsip *fail closed*: daftar role kosong atau role asing otomatis menghasilkan `false`.
- Berkas: `role-matrix.test.ts`.
