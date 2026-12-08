# Solusi · Latihan 3 · Nomor antrean yang stateless

Jawaban untuk Latihan 3 di [materi modul F10](../../README.md).

## Prasyarat

| Kebutuhan | Versi | Cek dengan |
|---|---|---|
| Node.js | 26.x | `node --version` |

## Menguji

```powershell
node --test
```

Hasil yang diharapkan: `pass 4` dan `fail 0`.

## Kenapa solusinya begini

- Test pertama membuktikan masalahnya lebih dulu pada [`ticket-counter.mjs`](../../kode/src/ticket-counter.mjs) yang asli: dua instance sama-sama menerbitkan nomor 1.
- Angka terakhir dipindah keluar dari service. Instance boleh mati, di-restart, atau ditambah tanpa mengulang nomor.
- Store menyediakan `increment`, bukan `get` dan `set`. Bila dua instance membaca angka 7 lalu sama-sama menulis 8, nomor 8 terbit dua kali (race condition). Kenaikan angka harus terjadi sebagai satu operasi di pemilik data.
- Store di memory ini hanya **peniru**. Test membuktikan bentuk desainnya benar, bukan bahwa data bertahan antar-proses. Untuk itu dibutuhkan database atau Redis sungguhan.
- Sequence database dan `INCR` bisa meninggalkan nomor yang bolong (mis. request gagal setelah nomor diambil). Bila bisnis menuntut nomor tanpa bolong, seperti nomor dokumen akuntansi, desainnya berbeda dan lebih mahal.
