# Solusi · Latihan 5 · Push yang ditolak

Jawaban untuk latihan di [materi modul](../../README.md). Prasyarat sama dengan [folder kode](../../kode/README.md).

## Menjalankan

Skrip ini membuat ulang skenarionya (pekerjaan Anda di skenario itu tertimpa), lalu menjalankan solusinya.

```powershell
.\solusi.ps1
```

## Menguji

`solusi.ps1` memanggil `periksa-latihan.ps1` di akhir. Hasil yang diharapkan: baris terakhir `LULUS`.

## Kenapa solusinya begini

- Penolakan berarti server punya commit yang tidak Andi miliki. `git push --force` akan "berhasil", tetapi menghapus commit Sari.
- `fetch` dipisah dari penggabungan supaya Anda bisa melihat dulu apa yang masuk (`git log main..origin/main`).
- Rebase dipilih karena commit Andi belum pernah dibagikan, jadi aman dibuat ulang. `git pull --rebase` melakukan dua langkah ini sekaligus.
- `git pull --no-rebase` juga menyelesaikan masalahnya, tetapi menghasilkan merge commit, yang tidak diminta latihan ini.
