# Solusi · Latihan 3 · Conflict saat rebase

Jawaban untuk latihan di [materi modul](../../README.md). Prasyarat sama dengan [folder kode](../../kode/README.md).

## Menjalankan

Skrip ini membuat ulang skenarionya (pekerjaan Anda di skenario itu tertimpa), lalu menjalankan solusinya.

```powershell
.\solusi.ps1
```

## Menguji

`solusi.ps1` memanggil `periksa-latihan.ps1` di akhir. Hasil yang diharapkan: baris terakhir `LULUS`.

## Kenapa solusinya begini

- Isi akhir file sama dengan latihan 2, tetapi bentuk riwayatnya berbeda: commit Anda diputar ulang di atas `main`, tanpa merge commit.
- Saat rebase berhenti, bagian `HEAD` adalah versi `main`, dan bagian bawah adalah commit Anda yang sedang diterapkan.
- Setelah `git add`, lanjutkan dengan `git rebase --continue`. Selama rebase belum selesai, Anda berada di detached HEAD (HEAD menunjuk commit, bukan branch).
- Bila branch memiliki beberapa commit, rebase bisa berhenti berkali-kali, sekali untuk tiap commit yang bertabrakan. `git rebase --abort` mengembalikan keadaan semula.
