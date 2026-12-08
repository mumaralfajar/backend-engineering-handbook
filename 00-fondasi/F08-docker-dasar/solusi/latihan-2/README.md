# Solusi · Modul F08 · Latihan 2 · Pengumuman dari bind mount

Jawaban untuk Latihan 2 di [materi modul](../../README.md).

## Prasyarat

Docker Desktop berjalan, dan image `f08-web:1.0` sudah di-build dari folder `kode/`.

## Menjalankan dan menguji

Dari folder ini:

```powershell
docker build -t f08-web:2.0 .
docker run -d --name f08-latihan-2 -p 127.0.0.1:18082:8080 --mount "type=bind,source=$PWD\config,target=/config,readonly" f08-web:2.0
curl.exe -s http://localhost:18082/pengumuman
```

```text
Rapat gudang hari Jumat pukul 09.00 WIB.
```

Ubah `config\pengumuman.txt` dan panggil lagi. Untuk kasus 404:

```powershell
docker run -d --name f08-latihan-2b -p 127.0.0.1:18083:8080 f08-web:2.0
curl.exe -si http://localhost:18083/pengumuman
```

```text
HTTP/1.1 404 Not Found
Content-Type: text/plain; charset=utf-8
Connection: close

belum ada pengumuman
```

Bersihkan:

```powershell
docker stop f08-latihan-2 f08-latihan-2b
docker rm f08-latihan-2 f08-latihan-2b
docker image rm f08-web:2.0
```

## Kenapa solusinya begini

- Pengumuman adalah konten yang sering berubah, jadi tidak ditanam di image.
- Yang di-mount adalah folder, bukan satu file, sehingga editor yang menyimpan dengan cara mengganti file tidak menimbulkan kejutan.
- Mount dibuat `readonly` karena aplikasi hanya perlu membaca.
- File dibaca di setiap request, sehingga tidak perlu restart.
- `Dockerfile` berangkat dari image `kode/` supaya yang terlihat hanya perubahannya. Di project nyata, Anda mengubah source asli, bukan menumpuk image seperti ini.
