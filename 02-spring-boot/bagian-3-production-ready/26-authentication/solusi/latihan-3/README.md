# Solusi · Latihan 3 · Pemeta Role JWT Keycloak

Jawaban untuk Latihan 3 pada [materi modul ini](../../README.md).

## Menjalankan & menguji

```powershell
java -ea .\KeycloakRoleMapper.java
```

## Kenapa solusinya begini

- Mengonversi klaim `roles` dari token Keycloak menjadi format `ROLE_<NAMA>` yang dikenali Spring Security.
- Berkas: `KeycloakRoleMapper.java`.
