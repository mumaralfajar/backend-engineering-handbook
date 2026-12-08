# F08 · Docker dasar

> **Bagian:** 00 · Fondasi bersama · **Level:** Pemula · **Estimasi:** ±5 jam
>
> **Prasyarat:** [F02 · Terminal & lingkungan kerja](../F02-terminal-dan-lingkungan-kerja/README.md), [F04 · Cara kerja internet & web](../F04-cara-kerja-internet-dan-web/README.md), dan Docker Desktop yang sudah terpasang ([SETUP.md bagian 3.3](../../SETUP.md#33-docker-desktop-dengan-wsl2))

Di modul ini Anda mengemas sebuah server HTTP kecil menjadi image (paket siap jalan berisi program beserta file yang dibutuhkannya), menjalankannya sebagai container (program yang berjalan terisolasi dari program lain), menyimpan datanya, menghubungkannya dengan container lain, lalu merangkai semuanya dengan Docker Compose. Keterampilan yang sama dipakai untuk menjalankan database dan message broker di seluruh materi, dan nanti untuk mengemas aplikasi Anda sendiri.

## Tujuan pembelajaran

Setelah menyelesaikan modul ini, Anda dapat:

1. Membedakan container dan virtual machine, serta menjelaskan apa yang dijalankan Docker Desktop di Windows.
2. Menjelaskan hubungan image, layer, tag, digest, registry, dan container.
3. Mengelola lifecycle container (membuat, menghentikan, memeriksa log, menghapus) serta memilih antara volume, bind mount, dan network sesuai kebutuhan.
4. Menulis Dockerfile dasar yang memanfaatkan build cache dan tidak berjalan sebagai root.
5. Merangkai beberapa service dengan Docker Compose.
6. Menjalankan, memeriksa, dan menghentikan service dari folder `infra/`.

## Konsep

### Masalah yang diselesaikan

Bayangkan sebuah tim yang membangun aplikasi stok gudang. Aplikasinya butuh PostgreSQL versi tertentu, Redis, dan runtime bahasa dengan versi tertentu. Developer baru menghabiskan hari pertamanya memasang semua itu. Di laptopnya terpasang PostgreSQL versi lama dari project sebelumnya, port-nya bentrok, dan sebuah query berperilaku lain daripada di server. Lalu muncul kalimat "di laptop saya jalan".

Akar masalahnya: aplikasi bergantung pada **lingkungan**, yaitu sistem file, library, versi runtime, dan konfigurasi, sementara lingkungan itu disusun dengan tangan di setiap mesin. Docker memindahkan susunan lingkungan ke dalam file teks yang bisa di-review dan di-commit, lalu membungkus hasilnya menjadi paket yang sama untuk semua mesin.

**Docker** adalah platform untuk membangun, membagikan, dan menjalankan paket tersebut. Bagian yang benar-benar membuat dan menjalankannya adalah **Docker Engine**, sebuah program yang terus berjalan di latar belakang dan menerima perintah dari perintah `docker` di terminal. **Docker Desktop** adalah aplikasi untuk Windows yang menyediakan Engine beserta perintahnya.

### Container vs virtual machine

**Virtual machine** (VM) adalah komputer tiruan lengkap. Sebuah software bernama hypervisor membagi hardware, dan setiap VM mem-boot sistem operasinya sendiri, termasuk kernel. **Kernel** adalah inti sistem operasi yang mengatur proses, memori, file, dan jaringan.

[**Container**](../../05-lampiran/glosarium.md#container) adalah proses biasa yang diisolasi. Ia melihat sistem file, daftar proses, dan jaringannya sendiri, tetapi tetap memakai kernel milik mesin tempat ia berjalan. Tidak ada sistem operasi yang perlu di-boot.

```mermaid
flowchart TB
    subgraph VM["Virtual machine"]
        A1[Aplikasi] --> G[OS tamu + kernel sendiri] --> HV[Hypervisor]
    end
    subgraph CT["Container"]
        C1[Container A] --> K[Satu kernel Linux]
        C2[Container B] --> K
    end
```

Konsekuensi praktisnya:

| | Virtual machine | Container |
|---|---|---|
| Yang dibawa | OS lengkap + aplikasi | Aplikasi + file yang dibutuhkannya |
| Waktu start | Waktu boot sebuah OS | Waktu start sebuah proses |
| Isolasi | Lebih kuat (batas hypervisor) | Lebih tipis (berbagi kernel) |

Keduanya bukan lawan. Server cloud umumnya adalah VM yang di dalamnya berjalan banyak container.

Lalu bagaimana dengan Windows? Image yang dipakai materi ini adalah image Linux, dan proses Linux butuh kernel Linux. Karena itu Docker Desktop menjalankan sebuah VM Linux ringan (lewat WSL2, Windows Subsystem for Linux versi 2), dan semua container Anda berjalan di dalamnya. Perintah `docker` yang Anda ketik di PowerShell hanyalah client yang berbicara dengan Docker Engine di VM tersebut. Ini menjelaskan dua hal yang sering membingungkan: batas memori container diatur lewat WSL, dan `localhost` di dalam container bukan laptop Anda.

### Image, layer, dan registry

[**Image**](../../05-lampiran/glosarium.md#image) adalah paket read-only berisi sistem file dan metadata (perintah yang dijalankan, environment variable, user). Container dibuat dari image. Hubungannya mirip class dan object: satu image bisa menghasilkan banyak container.

Image tersusun dari **layer**, yaitu kumpulan perubahan file yang ditumpuk berurutan. Layer tidak pernah berubah setelah dibuat. Image yang dijadikan titik awal untuk membangun image lain disebut **base image**. Kalau dua image berangkat dari base image yang sama, layer base itu disimpan sekali saja. Saat container dibuat, Docker menambahkan satu lapisan tipis yang bisa ditulis di atas tumpukan tadi, disebut writable layer. Semua file yang diubah container masuk ke sana, dan lapisan itu ikut hilang saat container dihapus.

[**Registry**](../../05-lampiran/glosarium.md#registry) adalah server penyimpanan image. Mengambil image dari registry disebut pull, mengirimnya disebut push. Kalau Anda tidak menyebut alamat registry, Docker memakai Docker Hub.

Nama `alpine:3.24.4` berarti repository `alpine` dengan **tag** `3.24.4`. Repository di sini adalah kumpulan versi sebuah image di registry, bukan repository Git. Tag adalah label yang bisa dipindahkan oleh penerbit image, jadi isi di balik sebuah tag dapat berubah. Tanpa tag, Docker memakai `latest`, yang hanyalah nama tag biasa dan tidak menjamin apa pun. **Digest** (`alpine@sha256:...`) adalah sidik jari isi image, sehingga selalu menunjuk isi yang persis sama.

Di modul ini image dasar yang dipakai adalah Alpine Linux, distribusi Linux berukuran kecil. Versinya di-pin ke `3.24.4`, artinya ditulis persis agar tidak berganti sendiri. Saat modul ini ditulis (Desember 2026), Alpine 3.25 baru saja dirilis, sedangkan seri 3.24 masih didukung sampai Juni 2028. Menaikkan versi dilakukan secara sadar dengan mengubah versinya, lalu menguji ulang.

### Lifecycle container

Container punya siklus hidup yang jelas:

```mermaid
stateDiagram-v2
    [*] --> Created: docker create
    Created --> Running: docker start
    Running --> Exited: docker stop / proses selesai
    Exited --> Running: docker start
    Exited --> [*]: docker rm
```

`docker run` adalah gabungan `create` dan `start` (dan melakukan pull bila image belum ada). Hal terpenting: **container hidup selama proses utamanya hidup**. Proses utama itu mendapat nomor proses 1 di dalam container, disebut **PID 1**. Begitu ia selesai, container berstatus `Exited` beserta sebuah exit code, angka yang menandakan cara proses berakhir (0 berarti normal, seperti yang Anda pelajari di [F02](../F02-terminal-dan-lingkungan-kerja/README.md)). Apa pun yang ditulis proses utama ke stdout (saluran keluaran normal) dan stderr (saluran keluaran error) disimpan Docker sebagai log container. Container yang `Exited` belum hilang; writable layer dan log-nya masih ada sampai Anda menjalankan `docker rm`.

`docker stop` mengirim signal `SIGTERM` ke PID 1. Signal adalah pesan singkat dari sistem operasi ke sebuah proses, dan `SIGTERM` berarti "tolong berhenti dengan rapi". Kalau setelah 10 detik (default untuk container Linux) proses masih hidup, Docker mengirim `SIGKILL` yang mematikannya paksa. PID 1 diperlakukan khusus oleh kernel Linux: signal yang tidak ia tangani akan diabaikan. Karena itu aplikasi yang menjadi PID 1 harus memang menangani `SIGTERM`.

### Menyimpan data: volume dan bind mount

Karena writable layer ikut terhapus bersama container, data yang penting harus disimpan di luarnya. Ada dua cara yang paling sering dipakai.

[**Volume**](../../05-lampiran/glosarium.md#volume) adalah penyimpanan yang dikelola Docker dan hidup terpisah dari container. Menghubungkan penyimpanan ke sebuah path di dalam container disebut mount (dalam kalimat: memasang). Volume yang Anda beri nama disebut named volume. **Bind mount** memetakan folder di host (laptop Anda) ke sebuah path di container.

| | Named volume | Bind mount |
|---|---|---|
| Lokasi data | Dikelola Docker | Folder pilihan Anda di host |
| Cocok untuk | Data database dan state aplikasi | File konfigurasi, source code saat development |
| Dibuka dari Windows | Tidak sebagai folder biasa | Ya, file biasa |
| Risiko | Lupa bahwa data lama masih ada | Container bisa mengubah atau menghapus file Anda |

Bind mount bisa ditulisi secara default, jadi tambahkan `readonly` bila container hanya perlu membaca.

Satu perilaku yang perlu diingat: memasang mount di atas folder yang sudah berisi file akan **menutupi** file tersebut. Pengecualiannya, volume yang masih kosong akan diisi salinan file dari image saat pertama kali dipasang.

### Network dan port

Setiap container punya ruang jaringan sendiri. `localhost` di dalam container berarti container itu sendiri. Agar container bisa berkomunikasi satu sama lain, Docker menghubungkannya ke **network**, yaitu jaringan virtual di dalam Docker. Container yang tidak Anda tentukan network-nya masuk ke network bawaan bernama `bridge`. Ada dua arah komunikasi yang harus dibedakan.

**Dari laptop ke container** memakai **port publishing**: `-p 127.0.0.1:8088:8080` berarti "port 8088 di laptop diteruskan ke port 8080 di container". Urutannya selalu host lalu container.

**Antar-container** memakai network. Di network buatan Anda sendiri (user-defined network), Docker menyediakan DNS internal sehingga container bisa saling memanggil dengan **nama**. Network `bridge` bawaan tidak menyediakan fitur itu. Antar-container tidak perlu `-p`; yang dipakai adalah port asli di container.

```mermaid
flowchart LR
    H[Browser di Windows] -->|localhost:8088| W[web :8080]
    subgraph N[network buatan sendiri]
        P[pemantau] -->|web:8080| W
    end
    W --> V[(volume /data)]
```

`web` dan `pemantau` di diagram akan Anda buat di Praktik.

> [!CAUTION]
> **Keamanan:** `-p 8088:8080` tanpa alamat IP membuka port di **semua** alamat host, sehingga komputer lain di jaringan yang sama (misalnya Wi-Fi kafe) bisa mengaksesnya bila firewall mengizinkan. Untuk development, tulis `127.0.0.1:` di depannya. Dokumentasi Docker juga mencatat bahwa pada Docker Engine sebelum 28.0.0, host di segmen jaringan yang sama masih bisa menjangkau port yang di-publish ke localhost, jadi jaga Docker Desktop tetap terbaru.

### Dockerfile

[**Dockerfile**](../../05-lampiran/glosarium.md#dockerfile) adalah resep untuk membangun image. Instruksi yang paling sering dipakai:

| Instruksi | Fungsi |
|---|---|
| `FROM` | Image dasar |
| `RUN` | Menjalankan perintah saat build |
| `COPY` | Menyalin file dari build context ke image |
| `WORKDIR` | Folder kerja untuk instruksi berikutnya |
| `ENV` | Environment variable yang tersimpan di image |
| `ARG` | Variabel untuk proses build |
| `USER` | User yang menjalankan proses |
| `EXPOSE` | Dokumentasi port; **tidak** mem-publish port |
| `HEALTHCHECK` | Perintah untuk memeriksa apakah aplikasi sehat |
| `CMD` | Perintah default saat container dijalankan |

**Build context** adalah folder yang Anda serahkan ke `docker build` (tanda `.` di akhir perintah). `COPY` mengambil file dari sana. File `.dockerignore` menyaring apa yang dikirim, supaya folder besar dan file rahasia tidak ikut.

Dua istilah lain di tabel perlu penjelasan. **root** adalah user administrator di Linux yang boleh melakukan apa saja. Tanpa `USER` (dan bila base image tidak menetapkannya), proses di container berjalan sebagai root. **Healthcheck** (health check, gagasan yang sama dengan pada load balancer di [F04](../F04-cara-kerja-internet-dan-web/README.md)) adalah perintah yang dijalankan Docker secara berkala; exit code 0 berarti sehat.

Docker menyimpan hasil setiap langkah di **build cache**. Pada build berikutnya, langkah yang tidak berubah dipakai ulang. Untuk `RUN`, yang dibandingkan adalah teks perintahnya. Untuk `COPY`, isi dan metadata file yang disalin (waktu modifikasi saja tidak dihitung). Begitu satu langkah berubah, **semua langkah sesudahnya** dijalankan ulang. Jadi urutkan dari yang jarang berubah ke yang sering berubah.

### Docker Compose

Menjalankan dua atau tiga container dengan `docker run` berarti beberapa perintah panjang yang harus diingat urutannya. [**Docker Compose**](../../05-lampiran/glosarium.md#docker-compose) memindahkannya ke satu file YAML (format teks untuk konfigurasi yang menyusun data dengan indentasi), biasanya `compose.yaml`. Anda mendeklarasikan **service** (definisi satu jenis container), volume, dan network, lalu `docker compose up` mewujudkannya. Compose mengelompokkan semua yang dibuatnya dalam satu **project**, dan membuat satu network default sehingga service bisa saling memanggil dengan nama service. Seluruh kumpulan service yang dijalankan bersama sering disebut stack.

## Praktik

Semua file ada di [`kode/`](./kode/README.md). Aplikasinya adalah server HTTP mainan dari shell script yang menghitung kunjungan dan menyimpan angkanya di file. Shell script dipilih agar Anda tidak perlu menguasai bahasa pemrograman apa pun dulu. Server ini hanya untuk belajar Docker.

### Langkah 1 · Memastikan Docker berjalan

Buka Docker Desktop, tunggu sampai engine berjalan, lalu dari root repository:

```powershell
docker version
docker compose version
Set-Location .\00-fondasi\F08-docker-dasar\kode
```

`docker version` harus menampilkan bagian `Client` dan `Server`. Kalau bagian `Server` berisi pesan error, engine belum berjalan. Contoh di modul ini diuji dengan Docker Engine 27.5.1 dan Compose 2.32.4; versi yang lebih baru dianjurkan.

### Langkah 2 · Membaca aplikasinya

Proses utama container adalah script ini:

```bash
#!/bin/sh
# File: kode/app/server.sh
set -eu

# Proses utama container (PID 1) harus menanggapi SIGTERM dari `docker stop`.
trap 'echo "SIGTERM diterima, server berhenti"; exit 0' TERM INT

echo "Server mendengarkan di port ${PORT}"
nc -lk -p "${PORT}" -e /app/handler.sh &
wait $!
```

`nc` (netcat) membuka port dan menjalankan `handler.sh` sekali untuk setiap koneksi. Baris `#!/bin/sh` (disebut shebang) memberi tahu Linux program apa yang membaca script ini. `set -eu` menghentikan script bila ada perintah gagal atau variabel yang belum diisi. `${PORT}` mengambil nilai environment variable `PORT`. `trap` mendaftarkan penanganan signal. Tanda `&` menjalankan `nc` di latar belakang, dan `wait $!` (`$!` adalah nomor proses yang baru dijalankan itu) membuat script tetap hidup selama `nc` hidup. Bagian inti `handler.sh`:

```bash
# File: kode/app/handler.sh
case "$path" in
    /)
        counter="${DATA_DIR}/kunjungan.txt"
        total=$(($(cat "$counter" 2>/dev/null || echo 0) + 1))
        echo "$total" > "$counter"
        # Tulis ke stdout proses utama (PID 1) agar muncul di `docker logs`.
        echo "${method} ${path} -> kunjungan ke-${total}" > /proc/1/fd/1
        reply "200 OK" "${SAPAAN} | kunjungan ke-${total} | host $(hostname)"
        ;;
    # ...
esac
```

`case` memilih cabang berdasarkan `$path`, yaitu path dari request. Setiap cabang diawali pola yang ditutup `)` dan diakhiri `;;`. `reply` adalah function di file yang sama untuk menulis response, dengan status sebagai argumen pertama dan isi sebagai argumen kedua. Selain `/`, ada cabang `/health` yang membalas `sehat` dan cabang `*` (semua path lain) yang membalas 404.

### Langkah 3 · Menulis Dockerfile dan build image

```dockerfile
# File: kode/Dockerfile
# BASE_IMAGE bisa diganti saat build: --build-arg BASE_IMAGE=...
ARG BASE_IMAGE=alpine:3.24.4
FROM ${BASE_IMAGE}

# Buat user biasa dan folder data miliknya, supaya aplikasi tidak berjalan sebagai root.
RUN addgroup -S app \
    && adduser -S -G app -u 10001 app \
    && mkdir /data \
    && chown app:app /data

WORKDIR /app
COPY --chmod=0755 app/ ./

ENV PORT=8080 \
    DATA_DIR=/data \
    SAPAAN="Halo dari container"

USER app
EXPOSE 8080

HEALTHCHECK --interval=5s --timeout=2s --retries=3 \
    CMD wget -q -O /dev/null "http://127.0.0.1:${PORT}/health" || exit 1

CMD ["/app/server.sh"]
```

Beberapa keputusan di file ini:

- `ARG` sebelum `FROM` membuat base image bisa diganti tanpa mengedit file, misalnya ke mirror (salinan registry) internal kantor.
- `RUN` membuat group dan user bernama `app`. Perintah-perintahnya dirangkai dengan `&&` (lanjut hanya bila berhasil) dalam satu `RUN`, sehingga menjadi satu layer. Tanda `\` menyambung baris.
- `HEALTHCHECK` memanggil `/health` dengan `wget` (client HTTP kecil) setiap 5 detik, dengan batas waktu 2 detik. Setelah gagal 3 kali berturut-turut, container ditandai `unhealthy`.
- `/data` dibuat dan diberi pemilik di image. Volume kosong yang dipasang di sana akan mewarisi isi dan kepemilikannya, sehingga user `app` bisa menulis.
- `--chmod=0755` memberi izin eksekusi. File dari Windows tidak membawa izin eksekusi ala Linux.
- `CMD ["..."]` memakai **exec form** (array JSON), sehingga program dijalankan langsung sebagai PID 1. Bentuk tanpa array (shell form) membungkusnya dengan `/bin/sh -c`, dan signal bisa tidak sampai ke aplikasi.

Build image dan beri nama `f08-web` dengan tag `1.0`:

```powershell
docker build -t f08-web:1.0 .
docker image history f08-web:1.0
```

Opsi `-t` memberi nama dan tag, dan `.` adalah build context. Build pertama men-download image Alpine. `docker image history` menampilkan riwayat image dari yang teratas. Potongan hasilnya, hanya kolom `CREATED BY` dan `SIZE`:

```text
CREATED BY                                      SIZE
...
COPY --chmod=0755 app/ ./ # buildkit            16.4kB
WORKDIR /app                                    8.19kB
RUN /bin/sh -c addgroup -S app     && adduse…   45.1kB
CMD ["/bin/sh"]                                 0B
ADD alpine-minirootfs-3.24.4-x86_64.tar.gz /…   9.09MB
```

Dua baris terbawah berasal dari image Alpine. Baris berukuran `0B` hanya mengubah metadata. Jalankan `docker build` sekali lagi tanpa mengubah apa pun, dan Anda akan melihat langkah-langkahnya bertanda `CACHED`.

### Langkah 4 · Menjalankan dan mengelola lifecycle

```powershell
docker run -d --name f08-web -p 127.0.0.1:8088:8080 f08-web:1.0
curl.exe -s http://localhost:8088/
curl.exe -s http://localhost:8088/
docker logs f08-web
docker ps
```

`-d` menjalankan di latar belakang, `--name` memberi nama container, dan `-p` mem-publish port. `docker logs` menampilkan log container, dan `docker ps` menampilkan daftar container yang sedang berjalan. Kita menulis `curl.exe` karena di Windows PowerShell 5.1, `curl` adalah alias untuk cmdlet lain. Response dan log (deretan hex setelah `host` adalah ID container, di mesin Anda berbeda):

```text
Halo dari container | kunjungan ke-1 | host 1330f065ad88
Halo dari container | kunjungan ke-2 | host 1330f065ad88
Server mendengarkan di port 8080
GET / -> kunjungan ke-1
GET / -> kunjungan ke-2
```

Di keluaran `docker ps`, kolom `STATUS` menampilkan `(healthy)` setelah `HEALTHCHECK` lulus. Sekarang jalankan perintah di dalam container dengan `docker exec`. `sh -c "..."` meminta shell di container menjalankan teks tersebut: `ps` mendaftar proses dan `id` menampilkan user yang aktif.

```powershell
docker exec f08-web sh -c "ps; id"
```

```text
PID   USER     TIME  COMMAND
    1 app       0:00 {server.sh} /bin/sh /app/server.sh
    7 app       0:00 nc -lk -p 8080 -e /app/handler.sh
...
uid=10001(app) gid=101(app) groups=101(app)
```

PID 1 adalah `server.sh`, dan semuanya berjalan sebagai `app`, bukan root. Hentikan, nyalakan lagi, lalu lihat apa yang berubah di writable layer:

```powershell
docker stop f08-web
docker start f08-web
curl.exe -s http://localhost:8088/
docker diff f08-web
```

```text
Halo dari container | kunjungan ke-3 | host 1330f065ad88
C /data
A /data/kunjungan.txt
```

Hitungan berlanjut karena container yang sama membawa writable layer yang sama. `docker diff` menunjukkan file yang ditambahkan (`A`) dan diubah (`C`). Sekarang hapus container dan buat yang baru:

```powershell
docker stop f08-web
docker rm f08-web
docker run -d --name f08-web -p 127.0.0.1:8088:8080 f08-web:1.0
curl.exe -s http://localhost:8088/
```

Hitungan kembali ke `kunjungan ke-1` dengan ID host baru. Data hilang bersama container lama.

### Langkah 5 · Menyimpan data di volume

```powershell
docker stop f08-web
docker rm f08-web
docker volume create f08-data
docker run -d --name f08-web -p 127.0.0.1:8088:8080 --mount type=volume,source=f08-data,target=/data f08-web:1.0
curl.exe -s http://localhost:8088/
curl.exe -s http://localhost:8088/
```

Ganti container, sekalian ubah sapaan lewat environment variable dengan `-e`:

```powershell
docker stop f08-web
docker rm f08-web
docker run -d --name f08-web -p 127.0.0.1:8088:8080 --mount type=volume,source=f08-data,target=/data -e SAPAAN="Halo dari volume" f08-web:1.0
curl.exe -s http://localhost:8088/
```

```text
Halo dari volume | kunjungan ke-3 | host d5747ddd0d54
```

Container-nya baru, angkanya berlanjut. Konfigurasi juga berubah tanpa build ulang. Itulah pola dasarnya: **satu image, konfigurasi dari luar**. Selain `--mount`, ada bentuk pendek `-v f08-data:/data`. Kita memakai `--mount` karena lebih eksplisit.

### Langkah 6 · Bind mount untuk development

Pasang folder `app` di laptop ke `/app` di container secara read-only:

```powershell
docker stop f08-web
docker rm f08-web
docker run -d --name f08-web -p 127.0.0.1:8088:8080 --mount "type=bind,source=$PWD\app,target=/app,readonly" f08-web:1.0
docker exec f08-web touch /app/baru.txt
```

```text
touch: /app/baru.txt: Read-only file system
```

Container tidak bisa menulis, tetapi Anda bisa mengubah file dari Windows. Coba ganti teks `tidak ditemukan` di `handler.sh`, simpan dengan line ending LF, lalu buka `http://localhost:8088/apa-saja`. Perubahannya terlihat tanpa build, karena `handler.sh` dibaca ulang setiap koneksi. Kembalikan teksnya setelah selesai. Aplikasi yang memuat kodenya sekali saat start tetap perlu di-restart atau memakai fitur hot reload (memuat ulang kode yang berubah tanpa restart).

### Langkah 7 · Menghubungkan container

```powershell
docker stop f08-web
docker rm f08-web
docker network create f08-net
docker run -d --name f08-web --network f08-net f08-web:1.0
docker run --rm --network f08-net alpine:3.24.4 wget -q -O - http://f08-web:8080/
```

Perintah terakhir membuat container sementara (`--rm` menghapusnya otomatis setelah selesai) yang memanggil server **dengan nama**. Teks setelah nama image menggantikan `CMD` bawaan; `wget -q -O -` mengambil sebuah URL dan mencetak isinya ke layar. Anda mendapat sapaan seperti sebelumnya, walaupun tidak ada port yang di-publish. Bandingkan dengan dua percobaan yang gagal:

```powershell
docker run --rm alpine:3.24.4 wget -q -O - http://f08-web:8080/
docker run --rm --network f08-net alpine:3.24.4 wget -q -O - http://localhost:8080/
```

```text
wget: bad address 'f08-web:8080'
wget: can't connect to remote host: Connection refused
```

Yang pertama gagal karena container client berada di network `bridge` bawaan, sehingga nama `f08-web` tidak dikenal. Yang kedua gagal karena `localhost` menunjuk container client itu sendiri. Bersihkan:

```powershell
docker stop f08-web
docker rm f08-web
docker network rm f08-net
docker volume rm f08-data
```

### Langkah 8 · Merangkai dengan Docker Compose

```yaml
# File: kode/compose.yaml
name: belajar-f08

services:
  web:
    build:
      context: .
      args:
        BASE_IMAGE: ${BASE_IMAGE:-alpine:3.24.4}
    environment:
      SAPAAN: ${SAPAAN:-Halo dari Compose}
    ports:
      # Hanya bisa diakses dari komputer ini.
      - "127.0.0.1:${WEB_PORT:-8088}:8080"
    volumes:
      - web-data:/data

  pemantau:
    image: ${BASE_IMAGE:-alpine:3.24.4}
    # init menambahkan proses kecil sebagai PID 1 yang meneruskan signal.
    init: true
    # "web" adalah nama service, diterjemahkan oleh DNS internal Docker.
    command:
      - /bin/sh
      - -c
      - while true; do echo "web $$(wget -q -O - http://web:8080/health)"; sleep 5; done
    depends_on:
      web:
        condition: service_healthy

volumes:
  web-data:
```

Service `web` dibangun dari Dockerfile di folder ini (`build`). Service `pemantau` memakai image jadi (`image`) dan mengganti perintahnya (`command`) dengan perulangan yang memanggil `/health`. Compose menambahkan nama project di depan nama volume, sehingga `web-data` menjadi `belajar-f08_web-data`.

`${WEB_PORT:-8088}` berarti "pakai variabel `WEB_PORT`, atau 8088 bila kosong". `$$` menghasilkan satu tanda `$` untuk shell di container, bukan untuk Compose. `depends_on` biasa hanya menunggu dependency **berjalan**, belum tentu siap. Dengan `condition: service_healthy`, `pemantau` menunggu sampai healthcheck `web` lulus.

`up` membuat dan menjalankan semuanya (`--build` membangun image lebih dulu), `ps` menampilkan statusnya, dan `logs` menampilkan log sebuah service (`--tail 2` membatasi dua baris terakhir).

```powershell
docker compose up -d --build
docker compose ps
docker compose logs pemantau --tail 2
curl.exe -s http://localhost:8088/
```

`pemantau` menulis satu baris setiap 5 detik. Kalau baru terlihat satu baris, ulangi perintah `logs` sesaat kemudian.

```text
pemantau-1  | web sehat
pemantau-1  | web sehat
Halo dari Compose | kunjungan ke-1 | host 389af185b972
```

Hentikan, nyalakan lagi, lalu panggil lagi:

```powershell
docker compose down
docker compose up -d
curl.exe -s http://localhost:8088/
```

Hasilnya `kunjungan ke-2`. Bila `curl.exe` tidak menampilkan apa pun, tunggu beberapa detik lalu ulangi. `down` menghapus container dan network, tetapi named volume dibiarkan. Untuk menghapus volume juga:

```powershell
docker compose down -v
```

### Langkah 9 · Menjalankan infrastruktur materi (folder infra/)

Folder [`infra/`](../../infra/README.md) berisi satu file Compose untuk semua service pendukung ketiga track: database, cache, message broker, dan lainnya. Setiap service diberi **Compose profile**, yaitu label yang membuat service hanya aktif bila profile-nya disebut. Dengan begitu laptop Anda tidak menjalankan belasan service sekaligus.

Periksa dulu isinya tanpa menjalankan apa pun. Dari folder `kode/`:

```powershell
Set-Location ..\..\..\infra
docker compose config --profiles
docker compose --profile postgres --profile redis config --services
docker compose --profile "*" config --quiet
```

Perintah pertama mendaftar semua profile, perintah kedua menampilkan:

```text
postgres
redis
```

Perintah ketiga tidak mengeluarkan apa pun bila file valid. Selanjutnya jalankan PostgreSQL. Download image pertama butuh koneksi internet dan waktu:

```powershell
docker compose --profile postgres up -d
docker compose --profile postgres ps
docker compose --profile postgres exec postgres psql -U postgres -d belajar -c "select version();"
```

Tunggu sampai kolom `STATUS` dari `ps` menampilkan `(healthy)` sebelum menjalankan `exec`. Perintah `exec` menjalankan `psql` (client PostgreSQL) di dalam container, jadi Anda tidak perlu memasangnya di Windows. Dari aplikasi di laptop, alamat database adalah `localhost:5432`. Dari container lain di network `belajar-net`, alamatnya `postgres:5432`. Ini persis perbedaan di Langkah 7. Bila status tidak kunjung `(healthy)`, baca penyebabnya dengan `docker compose --profile postgres logs --tail 50`. Bila muncul pesan `port is already allocated`, port tersebut sedang dipakai program lain; lihat bagian troubleshooting di [SETUP.md](../../SETUP.md).

> [!CAUTION]
> **Keamanan:** berbeda dari contoh di modul ini, port di file `infra/` di-publish tanpa `127.0.0.1:`, dan password default-nya sederhana. Jangan membiarkannya menyala di jaringan yang tidak Anda percaya, misalnya Wi-Fi publik.

Setelah selesai belajar:

```powershell
docker compose --profile "*" down
```

Data tetap aman di named volume. Semua service di sana memakai `restart: unless-stopped`, sehingga service yang masih berjalan akan menyala lagi saat Docker Desktop start. Daftar port, kredensial, [kebutuhan memori](../../infra/README.md#kebutuhan-memori), dan [cara reset data](../../infra/README.md#reset-data) ada di README folder tersebut.

### Menjalankan dan menguji

Folder `kode/` punya test end-to-end (menguji dari luar, seperti pengguna memakainya) yang membangun image, menjalankan stack, memeriksa response dan volume, lalu membersihkan dirinya:

```powershell
Set-Location ..\00-fondasi\F08-docker-dasar\kode
.\tes.ps1
```

Hasil yang diharapkan (baris progres Docker di antaranya dihilangkan):

```text
LULUS: /health menjawab sehat
LULUS: kunjungan pertama
LULUS: path asing 404
LULUS: data bertahan di volume
```

## Konvensi & best practice production

**Pin versi image.** Tulis `alpine:3.24.4`, bukan `alpine` atau `alpine:latest`. Build yang sama hari ini dan bulan depan seharusnya berangkat dari dasar yang sama.

> [!IMPORTANT]
> **Di production:** banyak tim mem-pin base image sampai ke digest (`FROM alpine:3.24.4@sha256:...`) supaya isinya tidak bisa berubah diam-diam. Harganya: perbaikan keamanan tidak masuk otomatis, jadi pasang bot pembaruan dependency (misalnya Dependabot) yang membuka pull request saat ada image baru, lalu build dan test sebelum di-merge.

Praktik lain yang lazim di tim profesional:

- **Satu proses utama per container.** Database dan aplikasi dipisah agar bisa di-restart, di-scale (ditambah jumlah salinannya), dan diperbarui sendiri-sendiri.
- **Anggap container sekali pakai.** Jangan memperbaiki server dengan `docker exec` lalu mengedit file di dalamnya. Ubah Dockerfile, build image baru, ganti container. Perubahan manual hilang saat container diganti dan tidak tercatat di Git.
- **Log ke stdout/stderr.** Docker mengumpulkannya, dan platform deployment membacanya dari sana. Log yang ditulis ke file di dalam container mudah hilang.
- **Konfigurasi lewat environment variable atau file yang di-mount**, sehingga image yang sama dipakai di staging dan production.
- **Jalankan sebagai user non-root** dengan `USER`. Kalau aplikasi dibobol, penyerang mendapat hak yang jauh lebih sedikit.
- **Jaga image tetap kecil** dengan base yang ramping. Untuk aplikasi yang perlu dikompilasi, pakai [multi-stage build](../../05-lampiran/glosarium.md#multi-stage-build), yaitu mengompilasi di satu image lalu menyalin hanya hasilnya ke image akhir yang kecil; ini dibahas di modul containerization tiap track.
- **Pakai healthcheck.** Proses yang hidup belum tentu bisa melayani request. Kubernetes (platform yang mengatur container di banyak server) memakai mekanisme sendiri (probe), tetapi gagasannya sama.

## Kesalahan umum (anti-pattern)

### 1. Script berakhiran CRLF

Windows lazim mengakhiri baris dengan CRLF, Linux dengan LF (lihat [F03](../F03-git-dan-github/README.md)). Kalau `server.sh` tersimpan dengan CRLF, baris pertamanya dibaca kernel sebagai `#!/bin/sh` ditambah karakter `\r`, dan program dengan nama itu tidak ada. Build tetap sukses, tetapi container langsung berhenti:

```text
exec /app/server.sh: no such file or directory
```

Pesannya menyesatkan karena file `server.sh` jelas ada. Perbaikannya: di VS Code klik `CRLF` di status bar, pilih `LF`, simpan, lalu build ulang. Cegah terulang dengan aturan Git:

```text
# File: kode/.gitattributes
# Script yang dijalankan di dalam container Linux wajib berakhiran LF.
*.sh text eol=lf
```

> [!WARNING]
> **Jebakan:** `.gitattributes` bekerja saat Git menyimpan atau mengambil file. Ia tidak mengubah file yang baru saja disimpan editor Anda dengan CRLF, sementara `docker build` membaca file di disk apa adanya. Periksa juga pengaturan editor.

### 2. PID 1 yang tidak menanggapi SIGTERM

```powershell
# Salah: shell sebagai PID 1 tanpa penanganan signal
docker run -d --name f08-bandel alpine:3.24.4 sh -c 'while true; do sleep 5; done'
docker stop f08-bandel
docker ps -a --filter name=f08-bandel
```

Akibatnya: `docker stop` menunggu sekitar 10 detik lalu mematikan paksa, dan statusnya `Exited (137)`. Angka 137 adalah 128 ditambah 9, nomor signal `SIGKILL`. Pada aplikasi sungguhan, request yang sedang diproses terputus dan setiap deployment melambat. Perbaikannya adalah menangani signal di aplikasi (seperti `trap` di `server.sh`), atau memakai `--init` bila programnya tidak bisa diubah:

```powershell
docker run -d --init --name f08-init alpine:3.24.4 sh -c 'while true; do sleep 5; done'
docker stop f08-init
docker rm f08-bandel f08-init
```

Container kedua berhenti dalam waktu sekitar satu detik. `--init` hanya memastikan signal sampai; menyelesaikan pekerjaan yang sedang berjalan (graceful shutdown) tetap tugas aplikasi.

### 3. Menyimpan secret di image

```dockerfile
# Contoh salah, tidak ada di kode/
ENV DB_PASSWORD=ganti-dengan-secret-anda
```

Secret adalah nilai rahasia seperti password atau API key. Akibatnya: nilai itu menjadi bagian metadata image. Siapa pun yang bisa men-download image dapat membacanya dengan `docker inspect`, perintah yang menampilkan metadata sebuah image atau container. Mengosongkannya di instruksi berikutnya tidak menghapus jejaknya dari riwayat image. `ARG` juga bukan tempat yang aman untuk secret. Perbaikannya: berikan secret saat **menjalankan** container (environment variable dari file `.env` yang tidak di-commit, atau secret manager), dan pakai build secret (`RUN --mount=type=secret`) bila dibutuhkan saat build.

### 4. Salah urutan sehingga cache tidak terpakai

```dockerfile
# File: solusi/latihan-3/Dockerfile.lambat (kurang baik, potongan)
COPY . .
RUN sleep 5 && wc -l < daftar-alat.txt > jumlah-alat.txt
```

Akibatnya: setiap perubahan kode menjalankan ulang langkah lambat (di sini `sleep` mewakili pemasangan dependency). Salin dulu daftar dependency, jalankan pemasangannya, baru salin kode. Anda akan mempraktikkannya di Latihan 3.

### 5. Menghapus volume tanpa sadar

`docker compose down -v` menghapus named volume yang dideklarasikan di file Compose. Di folder `infra/`, itu berarti tabel database Anda hilang permanen. Pakai `down` tanpa `-v` untuk berhenti biasa. Begitu pula perintah berakhiran `prune` (misalnya `docker system prune`), yang menghapus sekaligus banyak objek Docker yang dianggap tidak terpakai: baca penjelasan tentang apa yang akan dihapus sebelum menjawab `y`, karena mesin Anda mungkin menyimpan data project lain.

## Di dunia nyata

Di sebuah tim backend, Docker biasanya muncul di tiga tempat.

**Development lokal.** Repository menyertakan file Compose berisi dependency aplikasi. Developer baru menjalankan satu perintah dan mendapat database serta broker dengan versi yang sama dengan rekannya, tanpa memasang semuanya di Windows. Aplikasinya sendiri sering tetap dijalankan langsung dari IDE agar debugging nyaman.

**Pengujian.** Integration test (test yang menguji aplikasi bersama dependency sungguhannya) menjalankan database sungguhan di container sekali pakai, misalnya lewat [Testcontainers](../../05-lampiran/glosarium.md#testcontainers), sehingga hasil test tidak bergantung pada sisa data di mesin tertentu.

**Delivery.** Pipeline CI membangun image sekali, memberinya tag unik (misalnya hash commit), mem-push-nya ke registry, lalu image **yang sama** dipromosikan dari staging ke production. Yang berbeda antar-lingkungan hanya konfigurasi. Rollback berarti menjalankan lagi image versi sebelumnya.

Di production, container biasanya diatur oleh platform seperti Kubernetes atau layanan container milik cloud provider, bukan oleh `docker run` manual. Konsep image, port, environment variable, volume, signal, dan healthcheck tetap terpakai di sana.

Catatan non-teknis: Docker Desktop tidak selalu gratis. Menurut Docker Subscription Service Agreement yang dicek pada Desember 2026, pemakaian komersial tanpa langganan hanya untuk usaha dengan kurang dari 250 karyawan dan pendapatan tahunan di bawah US$10 juta, dan instansi pemerintah wajib berlangganan. Cek ketentuan terbarunya sebelum memakainya di laptop kantor.

## Latihan

Sebelum mulai, build image dari folder `kode/` dengan `docker build -t f08-web:1.0 .`.

1. **[Dasar]** Buktikan sendiri kapan data hilang. Jalankan `f08-web` tanpa volume: panggil, `stop` lalu `start`, panggil lagi, kemudian hapus, buat ulang, dan panggil lagi. Setelah itu coba dengan named volume. Tulis prediksi angka kunjungan sebelum setiap pemanggilan.
   - *Kriteria selesai:* tanpa volume angkanya 1, 2, lalu kembali 1; dengan volume, container kedua melanjutkan hitungan. Anda dapat menjelaskan perbedaannya. [Solusi](./solusi/latihan-1/README.md)
2. **[Menengah]** Tambahkan endpoint `/pengumuman` yang menampilkan isi `/config/pengumuman.txt`, dengan file tersebut berasal dari bind mount read-only. Bila file tidak ada, balas 404.
   - *Kriteria selesai:* teks di file muncul lewat `curl.exe`; mengubah file di Windows mengubah response tanpa build dan tanpa restart; tanpa mount, status code 404. [Solusi](./solusi/latihan-2/README.md)
   - *Petunjuk:* salin folder `kode/`, tambahkan satu cabang `/pengumuman)` di `case` pada `app/handler.sh` (simpan dengan LF), lalu build dengan tag baru, misalnya `f08-web:2.0`. Untuk memeriksa apakah file ada dan bisa dibaca, shell memakai `if [ -r "$file" ]; then ...; else ...; fi`, dan `$(cat "$file")` menghasilkan isi file. `curl.exe -i` menampilkan status code.
3. **[Menengah]** Perbaiki [`Dockerfile.lambat`](./solusi/latihan-3/Dockerfile.lambat) agar perubahan di `app.sh` tidak mengulang langkah `RUN` yang lambat. Kerjakan di salinan folder, dan jangan melihat `Dockerfile` solusi dulu.
   - *Kriteria selesai:* setelah mengubah `app.sh`, keluaran build menandai langkah `RUN` sebagai `CACHED`; setelah menambah baris di `daftar-alat.txt`, langkah itu dijalankan ulang. [Solusi](./solusi/latihan-3/README.md)
   - *Petunjuk:* opsi `-f` memilih Dockerfile yang namanya bukan `Dockerfile`: `docker build -f Dockerfile.lambat -t f08-cache:coba .`
4. **[Tantangan]** Tulis file Compose berisi `web` dan sebuah service `cadangan` yang menyalin `kunjungan.txt` dari volume ke folder `hasil/` di laptop. `cadangan` memakai profile sehingga tidak ikut menyala saat `up` biasa, dan hanya boleh membaca volume.
   - *Kriteria selesai:* `docker compose ps --services` setelah `up -d` hanya menampilkan `web`; `docker compose run --rm cadangan` menghasilkan `hasil/kunjungan.txt` berisi angka kunjungan terakhir. [Solusi](./solusi/latihan-4/README.md)
   - *Petunjuk:* tulis `profiles: [cadangan]` pada service tersebut. `docker compose run` menjalankan satu container sekali jalan dari sebuah service, termasuk service yang ber-profile. Di bagian `volumes` sebuah service, bentuk pendeknya `sumber:target`; tambahkan `:ro` untuk read-only, dan awali sumber dengan `./` untuk bind mount. Perintah `cp asal tujuan` di `command` menyalin file. Untuk `web`, arahkan `build.context` ke folder `kode/`.

## Ringkasan

- Container adalah proses terisolasi yang berbagi kernel; VM membawa kernel sendiri. Di Windows, container Linux berjalan di dalam VM WSL2 milik Docker Desktop.
- Image adalah tumpukan layer read-only; container menambahkan writable layer yang hilang saat container dihapus. Tag bisa berpindah, digest tidak.
- Container hidup selama PID 1 hidup. PID 1 harus menanggapi `SIGTERM`.
- Data penting disimpan di volume; bind mount untuk file yang ingin Anda kelola dari host.
- Dari host ke container pakai port publishing (utamakan `127.0.0.1`); antar-container pakai nama di network yang sama.
- Urutkan Dockerfile dari yang jarang berubah ke yang sering berubah, pin versi, jalankan sebagai non-root, dan jangan menaruh secret di image.
- Docker Compose mendeklarasikan seluruh stack dalam satu file; `down` mempertahankan volume, `down -v` menghapusnya.
- Infrastruktur materi dijalankan dari `infra/` dengan memilih profile.

## Referensi resmi

- [Docker · What is a container?](https://docs.docker.com/learn/content/what-is-a-container/)
- [Docker · How image layers and the build cache work](https://docs.docker.com/learn/content/how-image-layers-and-the-build-cache-work/)
- [Docker CLI · `docker image pull` (registry default, tag, digest)](https://docs.docker.com/reference/cli/docker/image/pull/)
- [Docker CLI · `docker container stop`](https://docs.docker.com/reference/cli/docker/container/stop/)
- [Docker CLI · `docker container run` (perlakuan khusus PID 1, `--init`)](https://docs.docker.com/reference/cli/docker/container/run/)
- [Docker Desktop · WSL 2 backend](https://docs.docker.com/desktop/features/wsl/)
- [Docker · Volumes](https://docs.docker.com/engine/storage/volumes/)
- [Docker · Bind mounts](https://docs.docker.com/engine/storage/bind-mounts/)
- [Docker · Networking overview](https://docs.docker.com/engine/network/)
- [Docker · Port publishing](https://docs.docker.com/engine/network/port-publishing/)
- [Dockerfile reference](https://docs.docker.com/reference/dockerfile/)
- [Docker Build · Cache invalidation](https://docs.docker.com/build/cache/invalidation/)
- [Docker Build · Best practices](https://docs.docker.com/build/building/best-practices/)
- [Docker Build · Build secrets](https://docs.docker.com/build/building/secrets/)
- [Docker Compose · Application model](https://docs.docker.com/compose/intro/compose-application-model/)
- [Docker Compose · Startup order](https://docs.docker.com/compose/how-tos/startup-order/)
- [Docker Compose · Profiles](https://docs.docker.com/compose/how-tos/profiles/)
- [Docker CLI · `docker compose down`](https://docs.docker.com/reference/cli/docker/compose/down/)
- [GitHub Docs · Ekosistem yang didukung Dependabot](https://docs.github.com/en/code-security/reference/supply-chain-security/supported-ecosystems-and-repositories)
- [Alpine Linux · Release branches](https://alpinelinux.org/releases/)
- [Docker Subscription Service Agreement](https://www.docker.com/legal/docker-subscription-service-agreement/)

---

← [F07 · NoSQL & caching](../F07-nosql-dan-caching/README.md) · [Fondasi](../README.md) · [Silabus](../../SILABUS.md) · [F09 · Dasar keamanan aplikasi web](../F09-dasar-keamanan-aplikasi-web/README.md) →
