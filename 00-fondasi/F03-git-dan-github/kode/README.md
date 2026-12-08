# Kode · F03 · Git & GitHub

Skrip pembuat repository latihan untuk [materi modul ini](../README.md).

## Prasyarat

| Kebutuhan | Versi | Cek dengan |
|---|---|---|
| Git | 2.40 atau lebih baru | `git --version` |
| PowerShell | 7.x atau Windows PowerShell 5.1 | `$PSVersionTable.PSVersion` |

Tidak perlu Docker, service dari `infra/`, akun GitHub, atau koneksi internet.

## Menjalankan

```powershell
.\buat-latihan.ps1 -Skenario dasar
```

| Skenario | Isi | Dipakai di |
|---|---|---|
| `dasar` | Perubahan belum di-commit dan file `.env` yang diabaikan | Langkah 1-2, latihan 1 |
| `cabang` | `main` dan `feature/diskon` sama-sama maju | Langkah 3 |
| `konflik` | Dua branch mengubah baris yang sama | Langkah 4, latihan 2 dan 3 |
| `remote` | `server.git` (bare) serta clone milik `andi` dan `sari` | Langkah 5, latihan 5 |
| `eol` | Riwayat berisi file CRLF, tanpa `.gitattributes` | Langkah 6, latihan 4 |
| `review` | Branch `feature/menu-baru` yang bermasalah | Kesalahan umum, latihan 6 |

Hasilnya ada di `$env:TEMP\belajar-git-f03\<skenario>\`. Folder lain bisa dipilih dengan `-Root`. Pakai nilai `-Root` yang sama saat memeriksa.

Pengaman yang dimiliki skrip:

- Hanya menulis `git config --local`. Config global dan system tidak diubah.
- Menolak membuat repository di dalam repository lain atau di folder materi.
- Hanya menghapus folder skenario yang memiliki file penanda `.belajar-f03`.

Skrip juga menyetel `core.editor=true` di repository latihan, sehingga `git merge` dan `git rebase --continue` memakai pesan bawaan tanpa membuka editor. Di repository biasa, editor akan terbuka (bisa jadi Vim: simpan dan keluar dengan `Esc`, lalu `:wq`). Karena editor dimatikan di repository latihan, selalu pakai `-m` saat `git commit`, kecuali untuk menyelesaikan merge.

Setelah selesai belajar, folder latihan boleh dihapus:

```powershell
cd $HOME
Remove-Item -Recurse -Force $env:TEMP\belajar-git-f03
```

## Menguji

```powershell
.\uji.ps1
```

Test membuat semua skenario di folder sementara tersendiri, memastikan latihan 1-5 dinilai belum lulus sebelum dikerjakan, menjalankan semua solusi, lalu menghapus folder tersebut.

Hasil yang diharapkan (baris terakhir):

```text
UJI LULUS: semua skenario dan solusi berjalan sesuai harapan.
```

## Struktur

```text
kode/
├── buat-latihan.ps1     # membuat skenario
├── periksa-latihan.ps1  # menilai latihan 1-5 (hanya membaca)
├── uji.ps1              # test seluruh skenario dan solusi
├── lib.ps1              # fungsi bantu bersama
└── templat/             # isi .gitignore dan .gitattributes untuk repository latihan
```

## Versi dependency

Tidak ada package pihak ketiga. Diuji dengan Git 2.45.1.windows.1, PowerShell 7.6.10, dan Windows PowerShell 5.1.
