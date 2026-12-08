# Solusi · Modul F08 · Latihan 3 · Memperbaiki urutan layer

Jawaban untuk Latihan 3 di [materi modul](../../README.md).

## Prasyarat

Docker Desktop berjalan.

## Menjalankan dan menguji

Dari folder ini:

```powershell
docker build -t f08-cache:baik .
docker run --rm f08-cache:baik
```

```text
Jumlah alat terdaftar: 3
```

Tambahkan satu baris komentar di `app.sh` (simpan dengan LF), lalu build lagi. Potongan keluarannya, diringkas:

```text
[3/5] COPY daftar-alat.txt ./
CACHED
[4/5] RUN sleep 5 && wc -l < daftar-alat.txt > jumlah-alat.txt
CACHED
[5/5] COPY app.sh ./
DONE
```

Untuk kriteria kedua, tambahkan satu baris (misalnya `palu`) di `daftar-alat.txt`, lalu build dan jalankan lagi. Langkah `COPY daftar-alat.txt` dan `RUN` tidak lagi bertanda `CACHED`, `RUN` makan waktu sekitar 5 detik, dan jumlah alat menjadi 4 (asalkan setiap baris diakhiri baris baru). Kembalikan file itu setelah selesai.

Sebagai pembanding, build versi lambat dengan `docker build -f Dockerfile.lambat -t f08-cache:lambat .`, ubah lagi `app.sh`, lalu ulangi perintah build itu: langkah `RUN` berjalan lagi sekitar 5 detik. Setelah selesai: `docker image rm f08-cache:baik f08-cache:lambat`.

## Kenapa solusinya begini

Cache sebuah langkah gugur bila input-nya berubah, dan semua langkah sesudahnya ikut diulang. `COPY . .` menjadikan seluruh folder sebagai input, sehingga perubahan kecil di kode menggugurkan langkah lambat. Dengan menyalin `daftar-alat.txt` saja lebih dulu, input langkah lambat hanyalah file yang memang ia butuhkan. Pola yang sama dipakai untuk file dependency seperti `package.json`, `pom.xml`, atau `.csproj`.
