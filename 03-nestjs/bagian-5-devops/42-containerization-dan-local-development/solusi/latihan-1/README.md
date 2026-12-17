# Solusi Latihan 1 · `dockerfile-linter.test.ts`

Memvalidasi `Dockerfile` agar wajib memakai multi-stage `AS builder`, user non-root `USER node`, dan tidak memakai tag `:latest`.

```powershell
node --test .\dockerfile-linter.test.ts
```
