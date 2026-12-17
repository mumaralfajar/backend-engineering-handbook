# Troubleshooting lingkungan di Windows

> **Bagian:** 05 · Lampiran · Panduan mengatasi kendala khas Windows 11, PowerShell 7, Docker Desktop/WSL2, .NET, Java, dan Node.js saat menjalankan modul handbook.

← [Lampiran](README.md) · [Silabus](../SILABUS.md)

Untuk setup awal dari nol, lihat [SETUP.md](../SETUP.md). Untuk kendala khusus container layanan pendukung, lihat juga [infra/README.md](../infra/README.md).

---

## 1. `ExecutionPolicy` memblokir skrip `.ps1` atau `pnpm`

**Gejala:** PowerShell menolak menjalankan `pnpm`, `corepack`, atau skrip `.ps1` dengan pesan `running scripts is disabled on this system`.

**Solusi:** Izinkan eksekusi skrip lokal untuk user aktif tanpa mengubah kebijakan mesin global:

```powershell
Set-ExecutionPolicy -ExecutionPolicy RemoteSigned -Scope CurrentUser
```

---

## 2. Versi ganda JDK / .NET / Node bentrok di `PATH`

**Gejala:** `java -version` masih menunjuk Java 17/21 padahal JDK 25 sudah ter-install, atau `dotnet --version` salah SDK.

**Solusi:**
1. Periksa urutan direktori di `PATH` dan `JAVA_HOME`:
   ```powershell
   $env:JAVA_HOME
   where.exe java
   where.exe dotnet
   where.exe node
   ```
2. Pastikan `%JAVA_HOME%\bin` (menunjuk ke folder JDK 25 Temurin) berada **di atas** folder `C:\Program Files\Common Files\Oracle\Java\javapath` pada System Environment Variables.
3. Untuk mengunci versi SDK .NET sementara pada folder tertentu, letakkan file `global.json` (atau pakai SDK 10 terbaru yang backward-compatible).

---

## 3. Port bentrok (`5432`, `6379`, `5000`, `8080`, `3000`)

**Gejala:** Container PostgreSQL/Redis gagal start atau aplikasi backend gagal bind port (`address already in use` / `An attempt was made to access a socket in a way forbidden by its access permissions`).

**Solusi:**
1. Cari proses yang memakai port (contoh port `5432`):
   ```powershell
   Get-NetTCPConnection -LocalPort 5432 -ErrorAction SilentlyContinue |
     Select-Object LocalAddress, LocalPort, State, OwningProcess,
       @{Name='Process';Expression={(Get-Process -Id $_.OwningProcess).ProcessName}}
   ```
2. Penyebab tersering di Windows adalah **PostgreSQL Windows Service** (`postgresql-x64-*`) yang otomatis berjalan di port `5432` sehingga bentrok dengan container Docker. Hentikan/ubah ke Manual lewat `services.msc` atau PowerShell Admin:
   ```powershell
   Stop-Service postgresql-x64-* -ErrorAction SilentlyContinue
   ```
3. Jika port diblokir oleh Windows Hyper-V dynamic port range (`excludedportrange`), cek dengan:
   ```powershell
   netsh interface ipv4 show excludedportrange protocol=tcp
   ```
   Lalu pindah ke port alternatif lewat env var (misalnya `PORT=5055` atau `ASPNETCORE_URLS=http://localhost:5055`).

---

## 4. Line ending `CRLF` merusak `./mvnw` dan script shell Docker

**Gejala:** Saat Docker container Linux menjalankan `./mvnw` atau `entrypoint.sh`, muncul error `/usr/bin/env: 'sh\r': No such file or directory` atau `Permission denied`.

**Solusi:**
1. Pastikan `.gitattributes` memaksa `LF` untuk `*.sh`, `mvnw`, dan `Dockerfile`.
2. Konversi file yang terlanjur `CRLF` via PowerShell atau Git, dan set executable bit di Git index untuk `mvnw`:
   ```powershell
   git update-index --chmod=+x mvnw
   ```
3. Di VS Code, cek pojok kanan bawah: ubah `CRLF` menjadi `LF` untuk skrip Linux/Docker.

---

## 5. Docker Desktop + WSL2 menghabiskan seluruh RAM laptop

**Gejala:** Proses `VmmemWSL` memakan 80%+ RAM saat menyalakan PostgreSQL, Kafka, dan observability stack bersamaan.

**Solusi:** Buat atau perbarui file `%UserProfile%\.wslconfig` untuk membatasi RAM dan swap WSL2:

```ini
[wsl2]
memory=6GB
processors=4
swap=2GB
```

Setelah menyimpan, restart WSL lewat PowerShell:

```powershell
wsl --shutdown
```

---

## 6. Path panjang (`MAX_PATH`) dan error Maven/pnpm di Windows

**Gejala:** `pnpm install` atau `git checkout` gagal dengan `Filename too long` atau error I/O pada nested `node_modules`.

**Solusi:** Aktifkan long paths di Git dan Windows:

```powershell
git config --global core.longpaths true
```

---

## 7. Gagal build .NET Native AOT di Windows

**Gejala:** `dotnet publish -p:PublishAot=true` gagal dengan error `Unable to find link.exe` atau `Desktop development with C++ workload required`.

**Solusi:** Pasang **Visual Studio Build Tools** dengan workload **Desktop development with C++** (menyertakan MSVC linker `link.exe` dan Windows SDK). Jika hanya butuh target Linux container tanpa meng-install C++ Build Tools di Windows, build image Linux melalui `Dockerfile` multi-stage (`mcr.microsoft.com/dotnet/sdk:10.0-aot`).

---

## 8. Corporate proxy / TLS inspection memblokir NuGet, Maven, atau pnpm

**Gejala:** `PKIX path building failed` di Maven, `UNABLE_TO_VERIFY_LEAF_SIGNATURE` di pnpm/Node, atau `NU1301` di NuGet saat berada di jaringan kantor.

**Solusi:** Export root CA sertifikat perusahaan Anda lalu daftarkan secara resmi ke trust store masing-masing tool (`NODE_EXTRA_CA_CERTS` untuk Node.js/pnpm, `keytool -importcert` ke `cacerts` untuk JDK, dan Windows Certificate Store untuk .NET)—jangan mematikan verifikasi TLS (`strict-ssl=false` atau `insecure`) di environment proyek.

> [!IMPORTANT]
> **Di production:** Jangan pernah menyalin workaround SSL/TLS non-verifying atau menonaktifkan firewall dari debugging lokal ke konfigurasi Dockerfile atau pipeline CI/CD.

> [!WARNING]
> **Jebakan:** Menyimpan seluruh proyek Java/Node di dalam folder OneDrive (`C:\Users\<user>\OneDrive\Documents\...`). Sinkronisasi cloud file lock OneDrive sering menyebabkan `EBUSY: resource busy or locked` saat `pnpm install` atau `mvnw` menulis ribuan file kecil. Simpan workspace belajar di folder lokal non-OneDrive seperti `C:\Users\<user>\projects\`.

---

← [Lampiran](README.md) · [Silabus](../SILABUS.md)
