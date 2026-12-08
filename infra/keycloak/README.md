# Keycloak: realm import

Folder `realms/` dipasang ke container Keycloak di `/opt/keycloak/data/import` (read-only). Karena container dijalankan dengan `start-dev --import-realm`, setiap berkas realm berformat JSON di folder itu di-import otomatis saat Keycloak start.

Saat ini folder `realms/` masih kosong (hanya berisi `.gitkeep`). Berkas realm untuk tiap track ditambahkan oleh modul Authentication (modul 26) dan capstone.

## Konvensi

- Satu berkas per realm, nama berkas sama dengan nama realm: `belajar-realm.json`, `minierp-realm.json`, `corebanking-realm.json`, `saasbooking-realm.json`.
- Isi berkas adalah hasil export realm dari Keycloak, bukan ditulis tangan dari nol.
- Jangan simpan secret sungguhan. Client secret dan password user contoh harus fiktif, misalnya `ganti-dengan-secret-anda`.

## Membuat berkas realm dari realm yang sudah ada

Cara paling praktis untuk materi ini:

1. Buat realm, client, dan role lewat Admin Console (`http://localhost:8180`).
2. Buka **Realm settings**, lalu pilih menu **Action** → **Partial export**, dan centang client serta group/role yang ingin disertakan.
3. Simpan berkas `realm-export.json` yang diunduh ke `infra/keycloak/realms/` dengan nama sesuai konvensi di atas.
4. Partial export **tidak menyertakan user** dan menyamarkan secret dengan `*`. Ganti secret yang tersamar dengan nilai fiktif, dan tambahkan user contoh secara manual di bagian `users` bila diperlukan.

Export lengkap (termasuk user) memakai perintah `kc.sh export`, tetapi perintah itu hanya boleh dijalankan saat server Keycloak **tidak** sedang berjalan. Cara itu dibahas di modul Authentication.

> [!WARNING]
> **Jebakan:** import hanya membuat realm yang **belum ada**. Kalau realm dengan nama yang sama sudah tersimpan di volume `keycloak-data`, perubahan pada berkas JSON tidak diterapkan. Hapus realm lewat Admin Console, atau reset volume Keycloak (lihat bagian reset data di [README infra](../README.md)), lalu start ulang.

> [!CAUTION]
> **Keamanan:** export lengkap dengan `kc.sh export` ikut menyertakan hash password, kredensial user, dan client secret. Periksa isi berkas sebelum di-commit, dan pastikan hanya berisi user dan secret fiktif.

Referensi: [Keycloak, Importing and exporting realms](https://www.keycloak.org/server/importExport) dan [Running Keycloak in a container](https://www.keycloak.org/server/containers).
