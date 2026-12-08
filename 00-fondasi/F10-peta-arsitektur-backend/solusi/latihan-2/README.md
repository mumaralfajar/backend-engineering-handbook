# Solusi · Latihan 2 · Hitung rantai panggilan sync

Jawaban untuk Latihan 2 di [materi modul F10](../../README.md).

## Prasyarat

| Kebutuhan | Versi | Cek dengan |
|---|---|---|
| Node.js | 26.x | `node --version` |

## Menguji

```powershell
node --test
```

Hasil yang diharapkan: `pass 2` dan `fail 0`.

## Jawaban

| Rantai | Availability | Menit gangguan per 30 hari | Latency |
|---|---|---|---|
| booking → payment → email | ±99,70% | ±129,5 | 840 ms |
| booking → payment (email lewat queue) | ±99,80% | ±86,4 | 340 ms |

## Kenapa solusinya begini

- Availability **dikalikan** karena request hanya berhasil bila semua service hidup. Rumus ini mengasumsikan gangguan antar-service tidak saling berhubungan. Di dunia nyata asumsi itu sering meleset, misalnya ketika ketiganya memakai database server yang sama, jadi anggap hasilnya perkiraan.
- Latency **dijumlahkan** karena panggilannya berurutan. Bila dua panggilan tidak saling bergantung dan dijalankan paralel, yang dihitung kira-kira yang paling lambat.
- Memindahkan email ke queue tidak membuat email lebih andal. Email hanya tidak lagi menentukan berhasil atau tidaknya booking. Sebagai gantinya, broker menjadi dependency baru yang belum masuk hitungan ini.
- Payment tetap sync dalam contoh ini karena pelanggan perlu tahu saat itu juga apakah pembayaran bisa dilanjutkan.
