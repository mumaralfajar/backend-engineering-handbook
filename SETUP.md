# Setup lingkungan kerja di Windows 11

Panduan ini menyiapkan semua tool yang dipakai materi untuk ketiga track: ASP.NET Core, Spring Boot, dan NestJS. Anda **tidak wajib** memasang semuanya. Pasang tool umum, lalu tool untuk track yang akan Anda pelajari. Tool fase lanjut (Kubernetes, cloud CLI, dan sebagainya) baru dibutuhkan jauh di belakang, jadi bisa ditunda.

Di akhir panduan ada skrip [`scripts/cek-lingkungan.ps1`](scripts/cek-lingkungan.ps1) yang memeriksa semuanya sekaligus. Skrip itu hanya membaca keadaan sistem dan tidak mengubah apa pun.

> [!NOTE]
> Versi di panduan ini dicek pada Desember 2026. Nomor patch bergerak cepat, jadi anggap angka patch sebagai contoh. Yang penting adalah major version-nya: .NET 10, Java 25, Node.js 26.

---

## Daftar isi

1. [Ringkasan kebutuhan](#1-ringkasan-kebutuhan)
2. [Persiapan: terminal dan winget](#2-persiapan-terminal-dan-winget)
3. [Tool umum: Git, VS Code, Docker Desktop](#3-tool-umum-git-vs-code-docker-desktop)
4. [Track ASP.NET Core: .NET 10 SDK](#4-track-aspnet-core-net-10-sdk)
5. [Track Spring Boot: JDK 25 dan Maven](#5-track-spring-boot-jdk-25-dan-maven)
6. [Track NestJS: Node.js 26 dan pnpm](#6-track-nestjs-nodejs-26-dan-pnpm)
7. [Extension VS Code per track](#7-extension-vs-code-per-track)
8. [Tool fase lanjut](#8-tool-fase-lanjut)
9. [Verifikasi akhir dengan cek-lingkungan.ps1](#9-verifikasi-akhir-dengan-cek-lingkunganps1)
10. [Troubleshooting](#10-troubleshooting)
11. [Referensi resmi](#11-referensi-resmi)

---

## 1. Ringkasan kebutuhan

Kolom **Dibutuhkan sejak** memakai nomor fase yang sama dengan [SILABUS.md](SILABUS.md): Fase 1 adalah Fondasi bersama, Fase 2 adalah Bagian I (bahasa), dan seterusnya sampai Fase 6 (Bagian V, DevOps). "Fase 0" berarti dipasang sebelum mulai belajar.

### 1.1 Wajib sejak awal

| Tool | Versi yang dipakai materi | Dibutuhkan sejak | Track |
|---|---|---|---|
| Git | 2.40 atau lebih baru (pakai versi terbaru) | Fase 0 | Semua |
| VS Code | Versi stabil terbaru | Fase 0 | Semua |
| Docker Desktop (backend WSL2) + Docker Compose v2 | Docker Desktop 4.x terbaru (Docker Engine/CLI 27.0+), Compose 2.20+ | Fase 0 (dipakai mulai Fondasi F06 dan F08) | Semua |
| .NET SDK | 10.0.x (.NET 10 LTS) | Fase 0 | ASP.NET Core |
| JDK (Eclipse Temurin) | 25 (Java 25 LTS) | Fase 0 | Spring Boot |
| Maven | 3.9 atau lebih baru (rilis terbaru saat ini 3.10.x), plus Maven Wrapper di setiap project | Fase 0 | Spring Boot |
| Node.js | 26.x LTS | Fase 0 | NestJS |
| pnpm | 10.15.0 (minimal 10) | Fase 0 | NestJS |

### 1.2 IDE opsional

VS Code sudah cukup untuk ketiga track. IDE berikut opsional, tetapi banyak dipakai di industri.

| IDE | Versi terbaru (Desember 2026) | Cocok untuk | Catatan lisensi |
|---|---|---|---|
| Visual Studio 2026 Community | 18.x | ASP.NET Core | Gratis untuk individu, pendidikan, dan open source. Organisasi di atas ambang tertentu wajib edisi berbayar. |
| JetBrains Rider | 2026.3 | ASP.NET Core | Gratis untuk penggunaan non-komersial; komersial berbayar. |
| IntelliJ IDEA | 2026.3 | Spring Boot | Sejak 2025.3 hanya ada satu distribusi. Fitur inti gratis; sebagian fitur (termasuk dukungan Spring yang lengkap) memerlukan langganan. |
| WebStorm | 2026.3 | NestJS | Gratis untuk penggunaan non-komersial; komersial berbayar. |

Cek ulang syarat lisensi di situs vendor sebelum memakai IDE berbayar untuk pekerjaan kantor.

### 1.3 Fase lanjut (boleh ditunda)

| Tool | Dibutuhkan sejak | Track | Dipakai untuk |
|---|---|---|---|
| k6 | Fase 5 (modul 41) | Semua | Load test |
| kubectl | Fase 6 (modul 45) | Semua | Mengelola cluster Kubernetes |
| Helm | Fase 6 (modul 45) | Semua | Package manager Kubernetes |
| kind | Fase 6 (modul 45) | Semua | Cluster Kubernetes lokal di dalam Docker |
| Terraform | Fase 6 (modul 46) | Spring Boot (AWS), NestJS (GCP) | Infrastructure as code |
| Azure CLI + Azure Developer CLI (azd) | Fase 6 (modul 46) | ASP.NET Core | Deploy ke Azure |
| AWS CLI | Fase 6 (modul 46) | Spring Boot | Deploy ke AWS |
| Google Cloud CLI | Fase 6 (modul 46) | NestJS | Deploy ke GCP |
| Ollama | Fase 7 (modul 49) | ASP.NET Core, Spring Boot | Menjalankan LLM lokal untuk modul AI/LLM dan capstone M5 |

---

## 2. Persiapan: terminal dan winget

### 2.1 Kenapa memakai winget

**winget** adalah package manager bawaan Windows 11. Dibanding mengunduh installer satu per satu, winget punya tiga keuntungan: perintahnya bisa disalin persis, ID paketnya jelas (tidak tertukar dengan situs palsu), dan update bisa dilakukan dengan satu perintah (`winget upgrade`).

Cek bahwa winget tersedia:

```powershell
winget --version
```

Kalau perintah itu tidak dikenali, pasang atau perbarui **App Installer** dari Microsoft Store.

Semua perintah instalasi di panduan ini memakai pola yang sama:

```powershell
winget install -e --id <ID-paket>
```

Flag `-e` (exact) memastikan winget hanya mencocokkan ID persis, sehingga tidak ada paket lain dengan nama mirip yang ikut terpilih. Untuk melihat detail paket tanpa memasangnya, pakai `winget show -e --id <ID-paket>`.

### 2.2 PowerShell 7

Windows 11 membawa **Windows PowerShell 5.1** (`powershell.exe`). Materi ini memakai **PowerShell 7** (`pwsh.exe`) karena lebih modern dan cross-platform. Keduanya bisa terpasang berdampingan.

```powershell
winget install -e --id Microsoft.PowerShell
```

Setelah itu, jadikan PowerShell 7 profile default di Windows Terminal (Settings → Startup → Default profile).

> [!WARNING]
> **Jebakan:** setiap kali Anda memasang tool atau mengubah environment variable, **tutup lalu buka terminal baru**. Terminal yang sudah terbuka tidak membaca perubahan PATH. Terminal terintegrasi di VS Code mewarisi environment dari VS Code, jadi tutup VS Code sepenuhnya lalu buka lagi.

---

## 3. Tool umum: Git, VS Code, Docker Desktop

### 3.1 Git

```powershell
winget install -e --id Git.Git
```

Alternatif: installer resmi dari [git-scm.com](https://git-scm.com/downloads/win).

Setelah terpasang, set identitas Anda. Contoh di bawah memakai data fiktif; ganti dengan milik Anda:

```powershell
git config --global user.name "Budi Santoso"
git config --global user.email "budi.santoso@example.com"
git config --global init.defaultBranch main
git --version
```

Urusan line ending (CRLF vs LF) sudah diatur oleh file `.gitattributes` di repository ini. Detailnya dibahas di modul F03.

### 3.2 VS Code

```powershell
winget install -e --id Microsoft.VisualStudioCode
```

Alternatif: [code.visualstudio.com](https://code.visualstudio.com/). Installer VS Code menambahkan perintah `code` ke PATH. Cek dengan:

```powershell
code --version
```

Daftar extension per track ada di [bagian 7](#7-extension-vs-code-per-track).

### 3.3 Docker Desktop dengan WSL2

Materi memakai Docker untuk menjalankan database, message broker, Keycloak, dan tool observability tanpa memasangnya langsung di Windows. Di Windows 11, Docker Desktop menjalankan engine-nya di dalam **WSL2** (Windows Subsystem for Linux versi 2), yaitu virtual machine Linux ringan yang dikelola Windows.

**Langkah 1: pastikan WSL2 terpasang dan terbaru.** Buka PowerShell **sebagai Administrator**:

```powershell
wsl --install
wsl --update
wsl --version
```

Kalau `wsl --install` baru pertama kali dijalankan, restart Windows setelahnya.

**Langkah 2: pasang Docker Desktop.**

```powershell
winget install -e --id Docker.DockerDesktop
```

Alternatif: installer dari [docs.docker.com/desktop/setup/install/windows-install](https://docs.docker.com/desktop/setup/install/windows-install/). Saat instalasi, pilih opsi **Use WSL 2 instead of Hyper-V**. Setelah selesai, jalankan Docker Desktop dan tunggu sampai statusnya **Engine running**.

**Langkah 3: verifikasi.**

```powershell
docker --version
docker compose version
docker info
docker run --rm hello-world
```

Perhatikan bahwa materi selalu menulis `docker compose` (dengan spasi, Compose v2 yang menjadi plugin Docker CLI), bukan `docker-compose` (Compose v1 yang sudah tidak dikembangkan).

> [!NOTE]
> Docker Desktop gratis untuk penggunaan pribadi, pendidikan, open source, dan bisnis kecil. Perusahaan di atas ambang jumlah karyawan atau pendapatan tertentu wajib berlangganan. Cek syarat terbaru di halaman Docker Subscription Service Agreement sebelum memakainya di laptop kantor.

#### Alokasi memori

Dengan backend WSL2, batas memori dan CPU Docker **tidak** diatur dari Docker Desktop, melainkan dari WSL. Secara default, VM WSL2 boleh memakai sampai 50% RAM Windows. Pada laptop 8 GB, artinya hanya sekitar 4 GB untuk semua container.

Ini penting karena infrastruktur materi cukup berat:

- **SQL Server** di container butuh **minimal 2 GB** memori agar bisa start. Dengan memori lebih kecil, container akan berhenti sendiri tanpa pesan error yang jelas.
- Kafka, Keycloak, dan stack observability (satu container `grafana/otel-lgtm` berisi OpenTelemetry Collector, Prometheus, Loki, Tempo, dan Grafana) masing-masing butuh ratusan MB sampai sekitar 1,5 GB; lihat [infra/README.md](infra/README.md#kebutuhan-memori).

Karena itu, file Compose bersama (`infra/docker-compose.yml`) memakai **profile**. Jalankan hanya profile track Anda (`aspnet`, `spring`, atau `nest`), dan matikan service yang tidak sedang dipakai:

```powershell
# Dari folder infra/
docker compose --profile aspnet up -d
docker compose --profile aspnet down
```

Detail profile dan daftar service-nya ada di [infra/README.md](infra/README.md).

| RAM laptop | Saran `memory` untuk WSL2 | Catatan |
|---|---|---|
| 8 GB | 4–5 GB | Jalankan satu profile saja. Hindari menjalankan IDE berat bersamaan dengan SQL Server + Kafka. |
| 16 GB | 8 GB | Nyaman untuk satu profile lengkap plus IDE. |
| 32 GB atau lebih | 12–16 GB | Bisa menjalankan beberapa profile sekaligus. |

Atur lewat aplikasi **WSL Settings** (cari di Start menu), atau buat file `%UserProfile%\.wslconfig`:

```text
# File: %UserProfile%\.wslconfig
[wsl2]
# Batas memori VM WSL2 (termasuk semua container Docker)
memory=8GB
# Jumlah logical processor yang boleh dipakai
processors=4
# Swap berbasis disk, dipakai saat memori penuh
swap=4GB
```

Setelah mengubah file ini, terapkan dengan mematikan WSL lalu menjalankan ulang Docker Desktop:

```powershell
wsl --shutdown
```

> [!TIP]
> Cek pemakaian memori container dengan `docker stats`. Kalau ada container yang berhenti dengan exit code 137, biasanya penyebabnya kehabisan memori (OOM).

---

## 4. Track ASP.NET Core: .NET 10 SDK

### 4.1 Instalasi

```powershell
winget install -e --id Microsoft.DotNet.SDK.10
```

Alternatif: installer dari [dotnet.microsoft.com/download/dotnet/10.0](https://dotnet.microsoft.com/download/dotnet/10.0). Kalau Anda memasang Visual Studio 2026 dengan workload **ASP.NET and web development**, SDK .NET 10 ikut terpasang.

Pastikan Anda memasang **SDK**, bukan hanya runtime. Runtime cukup untuk menjalankan aplikasi, tetapi tidak bisa membuat dan mem-build project.

### 4.2 Verifikasi

```powershell
dotnet --list-sdks
dotnet --version
```

`dotnet --list-sdks` harus memuat baris yang diawali `10.0.`. Beberapa SDK boleh terpasang berdampingan (misalnya 8.0 dan 10.0). Secara default, `dotnet` memakai SDK tertinggi, kecuali sebuah folder punya file `global.json` yang mem-pin versi lain. Itu sebabnya `dotnet --version` bisa menunjukkan versi berbeda di folder yang berbeda.

### 4.3 Sertifikat HTTPS development

Mulai Bagian II (Fase 3), aplikasi ASP.NET Core dijalankan dengan HTTPS di localhost. Untuk itu Anda perlu memercayai sertifikat development satu kali:

```powershell
dotnet dev-certs https --trust
```

Windows akan menampilkan dialog konfirmasi. Sertifikat ini hanya berlaku untuk localhost di mesin Anda.

### 4.4 IDE

- **VS Code + C# Dev Kit**: cukup untuk seluruh materi. Lihat [bagian 7](#7-extension-vs-code-per-track).
- **Visual Studio 2026 Community**: `winget install -e --id Microsoft.VisualStudio.Community`, lalu pilih workload **ASP.NET and web development** di Visual Studio Installer.
- **JetBrains Rider**: `winget install -e --id JetBrains.Rider`.

---

## 5. Track Spring Boot: JDK 25 dan Maven

Bagian ini paling panjang karena di Windows, urusan JDK paling sering bermasalah: banyak mesin punya beberapa JDK sekaligus (sisa installer Oracle lama, JDK bawaan IDE, JDK project kantor), dan urutan PATH menentukan mana yang benar-benar dipakai.

### 5.1 Tiga hal yang harus konsisten

Ada tiga cara sebuah tool menemukan Java, dan ketiganya harus menunjuk ke JDK 25:

| Yang dicek | Cara tool menemukan Java |
|---|---|
| `java -version` | Folder **pertama** di PATH yang berisi `java.exe` |
| `javac -version` | Folder **pertama** di PATH yang berisi `javac.exe` |
| `mvn -v` (dan `mvnw.cmd`) | Variabel **`JAVA_HOME`**; kalau kosong, baru memakai `java` dari PATH |

Kalau ketiganya tidak sejalan, gejalanya membingungkan: `java -version` menunjukkan 25 tetapi build Maven gagal dengan error `release version 25 not supported`, atau sebaliknya.

### 5.2 Instalasi JDK 25 (Eclipse Temurin)

**Eclipse Temurin** adalah distribusi OpenJDK gratis dari Eclipse Adoptium, dengan lisensi yang aman dipakai di production.

```powershell
winget install -e --id EclipseAdoptium.Temurin.25.JDK
```

Alternatif: installer MSI dari [adoptium.net](https://adoptium.net/temurin/releases/?version=25).

Secara default, installer Temurin memasang JDK ke `C:\Program Files\Eclipse Adoptium\jdk-25.<versi>-hotspot\` dan menambahkan folder `bin`-nya ke PATH, tetapi **tidak** mengisi `JAVA_HOME`. Kita akan mengisinya sendiri di scope user.

> [!WARNING]
> **Jebakan:** installer MSI Temurin bersifat per-machine, jadi fitur "Add to PATH" (aktif secara default) menulis folder `bin` JDK ke **PATH system**, yang selalu dicari sebelum PATH user (lihat 5.4). Selama entri itu ada, `java` tetap menunjuk ke JDK tersebut walaupun `JAVA_HOME` diganti. Kalau Anda berencana memasang lebih dari satu JDK dan berpindah lewat `JAVA_HOME` (5.5), pilih salah satu: pasang secara interaktif (`winget install -e --id EclipseAdoptium.Temurin.25.JDK --interactive`) lalu nonaktifkan fitur "Add to PATH", atau hapus entri `...\Eclipse Adoptium\jdk-*\bin` dari PATH system (butuh hak Administrator) sehingga `%JAVA_HOME%\bin` di PATH user yang menentukan.

Cari tahu nama folder persisnya:

```powershell
Get-ChildItem 'C:\Program Files\Eclipse Adoptium' -Directory
```

> [!NOTE]
> IntelliJ IDEA juga bisa mengunduh JDK (menu Project Structure → SDKs → Download JDK) ke folder `%USERPROFILE%\.jdks`. JDK di sana sama sahnya. Yang penting, `JAVA_HOME` menunjuk ke folder JDK 25 yang benar.

### 5.3 Instalasi Maven

Apache Maven tidak tersedia di repository winget resmi, jadi kita pasang dari arsip resminya:

1. Unduh **Binary zip archive** (`apache-maven-<versi>-bin.zip`) dari [maven.apache.org/download.cgi](https://maven.apache.org/download.cgi). Versi stabil terbaru saat panduan ini ditulis adalah 3.10.2; seri 3.9.x masih didukung (catatan: Maven Wrapper bawaan proyek Spring Boot di materi ini memakai 3.9.x). Maven 4 masih berstatus preview, jadi belum dipakai di materi.
2. (Disarankan) cocokkan checksum SHA-512 yang tertera di halaman unduhan:

   ```powershell
   Get-FileHash "$HOME\Downloads\apache-maven-3.10.2-bin.zip" -Algorithm SHA512
   ```

3. Ekstrak ke folder tanpa spasi, misalnya `C:\Tools`:

   ```powershell
   New-Item -ItemType Directory -Force C:\Tools | Out-Null
   Expand-Archive "$HOME\Downloads\apache-maven-3.10.2-bin.zip" -DestinationPath C:\Tools
   ```

4. Tambahkan `C:\Tools\apache-maven-3.10.2\bin` ke PATH user (langkah di 5.4).

#### Maven Wrapper

Setiap project Spring Boot di materi ini membawa **Maven Wrapper**: file `mvnw` (Linux/macOS), `mvnw.cmd` (Windows), dan `.mvn/wrapper/maven-wrapper.properties`. Wrapper mengunduh versi Maven yang di-pin di file properties itu (ke `%USERPROFILE%\.m2\wrapper`) lalu memakainya untuk build.

Kenapa ini penting: semua orang di tim, termasuk server CI, memakai versi Maven yang **sama persis**, tanpa bergantung pada Maven yang kebetulan terpasang di mesin masing-masing. Itu sebabnya di project materi Anda akan lebih sering mengetik:

```powershell
.\mvnw.cmd -v
.\mvnw.cmd test
```

Maven global (`mvn`) tetap dipasang karena dipakai di modul awal sebelum project punya wrapper, dan untuk menambahkan wrapper ke project baru (`mvn wrapper:wrapper`). Ingat bahwa wrapper juga memakai `JAVA_HOME`, jadi aturan di 5.1 tetap berlaku.

### 5.4 Set JAVA_HOME dan PATH (scope user)

Kita memakai scope **user** karena tidak butuh hak Administrator dan tidak memengaruhi akun lain di mesin yang sama. Variabel user dengan nama yang sama (misalnya `JAVA_HOME`) mengalahkan variabel system. Pengecualiannya adalah `PATH`: Windows menggabungkan PATH system **lalu** PATH user, sehingga entri di PATH system selalu dicari lebih dulu. Konsekuensinya dibahas di 5.6.

**Cara 1: lewat dialog Windows (disarankan untuk pemula).**

1. Jalankan `rundll32 sysdm.cpl,EditEnvironmentVariables` (atau cari "Edit environment variables for your account" di Start menu).
2. Di bagian **User variables**, klik **New**: nama `JAVA_HOME`, nilai folder JDK 25, misalnya `C:\Program Files\Eclipse Adoptium\jdk-25.0.5.11-hotspot`. Folder root JDK, **bukan** folder `bin`.
3. Masih di User variables, pilih `Path` → **Edit** → **New**, isi `%JAVA_HOME%\bin`, lalu klik **Move Up** sampai paling atas.
4. Tambahkan juga folder `bin` Maven, misalnya `C:\Tools\apache-maven-3.10.2\bin`.
5. Klik OK di semua dialog, lalu buka terminal baru.

**Cara 2: lewat PowerShell.** Ada satu detail teknis: entri `%JAVA_HOME%\bin` hanya diekspansi bila PATH disimpan sebagai tipe registry `REG_EXPAND_SZ`. `[Environment]::SetEnvironmentVariable` menyimpan PATH sebagai `REG_SZ` biasa, sehingga `%JAVA_HOME%` tidak akan diekspansi. Karena itu PATH kita tulis lewat registry, sedangkan `JAVA_HOME` lewat `SetEnvironmentVariable` di langkah terakhir (langkah ini juga memberi tahu Windows bahwa environment berubah).

```powershell
# Ganti dengan folder hasil instalasi di mesin Anda
$jdk   = 'C:\Program Files\Eclipse Adoptium\jdk-25.0.5.11-hotspot'
$maven = 'C:\Tools\apache-maven-3.10.2\bin'

# 1. Tambahkan entri ke depan PATH user, simpan sebagai REG_EXPAND_SZ
$key = [Microsoft.Win32.Registry]::CurrentUser.OpenSubKey('Environment', $true)
$old = [string]$key.GetValue('Path', '', [Microsoft.Win32.RegistryValueOptions]::DoNotExpandEnvironmentNames)
$parts = @($old -split ';' | Where-Object { $_ })
foreach ($entry in @($maven, '%JAVA_HOME%\bin')) {
    if ($parts -notcontains $entry) { $parts = @($entry) + $parts }
}
$key.SetValue('Path', ($parts -join ';'), [Microsoft.Win32.RegistryValueKind]::ExpandString)
$key.Close()

# 2. Set JAVA_HOME di scope user (sekaligus memberi tahu Windows bahwa environment berubah)
[Environment]::SetEnvironmentVariable('JAVA_HOME', $jdk, 'User')
```

Buka terminal baru, lalu verifikasi:

```powershell
$env:JAVA_HOME
java -version
javac -version
mvn -v
```

Ketiga perintah terakhir harus menyebut versi 25. Pada output `mvn -v`, perhatikan baris `Java version: 25...` dan `runtime:` yang menunjuk ke folder `JAVA_HOME`.

### 5.5 Beralih antar versi JDK

Di dunia kerja, Anda mungkin perlu JDK 17 atau 21 untuk project lama dan JDK 25 untuk materi ini. Ada dua pendekatan.

**Permanen (default untuk semua terminal baru):** ubah nilai `JAVA_HOME` user saja. Karena PATH berisi `%JAVA_HOME%\bin`, `java` ikut berpindah. Cara ini hanya berlaku bila tidak ada folder `bin` JDK lain di PATH system (lihat catatan di 5.2 dan 5.6); periksa dengan `Get-Command java -All`.

```powershell
[Environment]::SetEnvironmentVariable('JAVA_HOME', 'C:\Program Files\Eclipse Adoptium\jdk-21.0.9.10-hotspot', 'User')
```

**Sementara (hanya terminal saat ini):** tambahkan function berikut ke profile PowerShell Anda (`notepad $PROFILE`):

```powershell
# File: $PROFILE
# Mengganti JDK hanya untuk sesi terminal ini
function Use-Jdk {
    param([Parameter(Mandatory)][string]$Path)
    if (-not (Test-Path (Join-Path $Path 'bin\java.exe'))) {
        throw "Bukan folder JDK: $Path"
    }
    $env:JAVA_HOME = $Path
    $env:Path = (Join-Path $Path 'bin') + ';' + $env:Path
    java -version
}
```

Pemakaian: `Use-Jdk 'C:\Program Files\Eclipse Adoptium\jdk-21.0.9.10-hotspot'`. Begitu terminal ditutup, JDK kembali ke default.

Di IntelliJ IDEA, JDK diatur per project (Project Structure → Project → SDK), terlepas dari `JAVA_HOME`. Itu sebabnya build di IDE bisa sukses sementara `mvn` di terminal gagal, atau sebaliknya.

### 5.6 Jebakan: folder Oracle `javapath` mendahului PATH user

> [!WARNING]
> **Jebakan:** Anda sudah memasang JDK 25 dan mengisi `JAVA_HOME`, tetapi `java -version` tetap menunjukkan Java 8 (atau versi lama lain). Ini sangat umum di mesin yang pernah memasang Java dari installer Oracle.

**Penyebabnya.** Installer Java dari Oracle menambahkan folder launcher seperti berikut ke **PATH system**:

- `C:\Program Files\Common Files\Oracle\Java\javapath`
- `C:\Program Files (x86)\Common Files\Oracle\Java\javapath`
- `C:\Program Files (x86)\Common Files\Oracle\Java\java8path`

Folder itu berisi `java.exe` kecil yang meneruskan ke JRE/JDK Oracle. Karena Windows mencari PATH system **sebelum** PATH user, `java.exe` di folder itu selalu menang, berapa pun urutan yang Anda atur di PATH user. Sementara itu `mvn` memakai `JAVA_HOME`, sehingga `java` dan `mvn` bisa memakai versi berbeda.

**Cara mendeteksi.**

```powershell
# Semua java.exe di PATH, sesuai urutan pencarian (yang pertama yang dipakai)
Get-Command java -All | Select-Object Source

# Sama, versi tool bawaan Windows. Tulis where.exe, karena di PowerShell
# "where" adalah alias untuk Where-Object.
where.exe java

# Lihat isi PATH system dan PATH user secara terpisah
[Environment]::GetEnvironmentVariable('Path', 'Machine') -split ';'
[Environment]::GetEnvironmentVariable('Path', 'User') -split ';'
```

Kalau baris pertama hasil `Get-Command java -All` adalah salah satu folder `Oracle\Java\javapath` atau `java8path`, Anda terkena jebakan ini. Skrip `cek-lingkungan.ps1` juga mendeteksinya secara otomatis.

**Cara memperbaiki** (pilih salah satu, urut dari yang paling bersih):

1. **Uninstall Java Oracle lama** yang tidak lagi dipakai, lewat Settings → Apps → Installed apps (cari "Java"). Uninstaller Oracle biasanya ikut menghapus entri `javapath` dari PATH system. Cek lagi dengan `Get-Command java -All`.
2. **Hapus entri `javapath`/`java8path` dari PATH system** bila Java Oracle itu masih dibutuhkan aplikasi lain lewat path lengkapnya. Langkah ini butuh hak Administrator: buka "Edit the system environment variables" → Environment Variables → bagian **System variables** → `Path` → hapus entri tersebut.
3. **Pindahkan JDK 25 ke PATH system** di atas entri Oracle (juga butuh Administrator). Cara ini berhasil, tetapi menyulitkan saat berganti versi karena Anda harus mengedit PATH system lagi.

Untuk keperluan darurat di satu terminal saja, tanpa mengubah apa pun secara permanen:

```powershell
$env:Path = "$env:JAVA_HOME\bin;$env:Path"
java -version
```

> [!IMPORTANT]
> **Di production:** server build dan container tidak memakai PATH Windows Anda. Itu sebabnya project memakai Maven Wrapper dan, nanti di Bagian V, image container dengan JDK yang di-pin secara eksplisit. Lingkungan lokal yang konsisten membuat perbedaan antara "jalan di laptop saya" dan "jalan di CI" lebih mudah dilacak.

### 5.7 IDE

- **IntelliJ IDEA**: `winget install -e --id JetBrains.IntelliJIDEA`.
- **VS Code**: pasang Extension Pack for Java dan Spring Boot Extension Pack ([bagian 7](#7-extension-vs-code-per-track)). Extension Java di VS Code juga membaca `JAVA_HOME` atau setting `java.jdt.ls.java.home`.

---

## 6. Track NestJS: Node.js 26 dan pnpm

### 6.1 Kenapa memakai version manager

Project Node.js sering menuntut versi Node tertentu. Dengan **version manager**, Anda bisa memasang beberapa versi Node berdampingan dan berpindah dengan satu perintah, tanpa harus uninstall lalu memasang ulang Node.js. Di Windows, pilihan yang umum adalah **nvm-windows**.

Perhatikan bahwa nvm-windows adalah project terpisah dari `nvm` untuk Linux/macOS; perintahnya mirip, tetapi tidak identik.

### 6.2 Instalasi Node.js 26 lewat nvm-windows

Kalau sebelumnya Anda memasang Node.js dengan installer biasa, uninstall dulu lewat Settings → Apps agar tidak bentrok dengan Node yang dikelola nvm.

```powershell
winget install -e --id AuthorSoftware.NVMWindows
```

nvm-windows versi 2 kini dikembangkan di [github.com/nvm-windows/nvm](https://github.com/nvm-windows/nvm). ID winget lama `CoreyButler.NVMforWindows` masih ada, tetapi berisi seri 1.x.

Buka terminal baru, lalu:

```powershell
nvm install 26
nvm use 26
nvm ls
node -v
npm -v
```

Perintah lain yang berguna: `nvm ls releases` (versi yang tersedia untuk diunduh) dan `nvm use lts` (beralih ke LTS terbaru yang terpasang).

**Alternatif tanpa version manager:** `winget install -e --id OpenJS.NodeJS.LTS`, atau installer dari [nodejs.org](https://nodejs.org/en/download). Cara ini lebih sederhana, tetapi berpindah versi menjadi lebih repot.

> [!NOTE]
> Sampai Node.js 26, versi **genap** menjadi LTS dan versi **ganjil** hanya berstatus Current selama beberapa bulan. Mulai Node.js 27 (rilis April 2027) jadwalnya berubah: hanya ada satu major per tahun, dan setiap major menjadi LTS pada Oktober berikutnya. Materi memakai Node.js 26 LTS. Skrip cek akan memberi peringatan bila Node.js yang Anda pakai belum berstatus LTS (masih Current).

### 6.3 pnpm

**pnpm** adalah package manager Node.js yang dipakai di track NestJS. Dibanding npm, pnpm menyimpan setiap versi package satu kali di store global lalu menautkannya ke project, sehingga instalasi lebih cepat dan hemat disk. pnpm juga lebih ketat: project tidak bisa memakai package yang tidak dideklarasikan di `package.json`.

**Status Corepack.** Panduan lama sering menyarankan `corepack enable` untuk mengaktifkan pnpm. Cara itu **tidak berlaku lagi** di Node.js 26: Node.js TSC memutuskan berhenti membundel Corepack mulai Node.js 25. Jadi pasang pnpm dengan salah satu cara berikut.

**Cara 1 (disarankan bila memakai nvm-windows): winget.** pnpm terpasang sebagai executable mandiri, tidak terikat ke versi Node tertentu, sehingga tetap ada saat Anda berganti versi Node.

```powershell
winget install -e --id pnpm.pnpm
```

**Cara 2: lewat npm.** Cara ini yang dianjurkan dokumentasi pnpm untuk Windows. Kekurangannya, dengan nvm-windows package global terpasang per versi Node, jadi perintah ini harus diulang setiap kali memasang versi Node baru.

```powershell
npm install -g pnpm@latest
```

Dokumentasi pnpm juga menyediakan skrip instalasi PowerShell (`get.pnpm.io/install.ps1`), dengan catatan Windows Defender kadang memblokir executable hasil instalasi tersebut.

Verifikasi:

```powershell
pnpm -v
```

Project materi mencantumkan versi pnpm di field `packageManager` pada `package.json`. pnpm versi baru membaca field itu dan memakai versi yang di-pin, sehingga semua orang memakai versi yang sama.

### 6.4 IDE

- **VS Code**: pilihan utama track ini. Extension ada di [bagian 7](#7-extension-vs-code-per-track).
- **WebStorm**: `winget install -e --id JetBrains.WebStorm`.

---

## 7. Extension VS Code per track

Pasang dari panel Extensions (Ctrl+Shift+X) dengan mencari ID-nya, atau lewat terminal dengan `code --install-extension <ID>`.

| Track | Extension | ID | Kegunaan |
|---|---|---|---|
| Umum | Container Tools | `ms-azuretools.vscode-containers` | Mengelola container dan image, menggantikan fitur utama extension Docker lama |
| Umum | Docker DX | `docker.docker` | IntelliSense untuk Dockerfile dan file Compose |
| Umum | EditorConfig | `EditorConfig.EditorConfig` | Menerapkan aturan `.editorconfig` repository ini |
| Umum | YAML | `redhat.vscode-yaml` | Validasi YAML (Compose, Kubernetes, GitHub Actions) |
| Umum | REST Client | `humao.rest-client` | Menjalankan request dari file `.http` |
| Umum (opsional) | WSL | `ms-vscode-remote.remote-wsl` | Membuka folder di dalam WSL |
| ASP.NET Core | C# Dev Kit | `ms-dotnettools.csdevkit` | Solution explorer, test explorer, debugging. Otomatis memasang extension C# (`ms-dotnettools.csharp`) |
| ASP.NET Core | SQL Server (mssql) | `ms-mssql.mssql` | Menjalankan query ke SQL Server |
| Spring Boot | Extension Pack for Java | `vscjava.vscode-java-pack` | Language support, debugger, Maven, test runner |
| Spring Boot | Spring Boot Extension Pack | `vmware.vscode-boot-dev-pack` | Spring Boot Tools, Spring Initializr, Spring Boot Dashboard |
| NestJS | Biome / Oxc (`oxlint`) | `biomejs.biome` / `oxc.oxc-vscode` | Linting & formatting TypeScript |
| NestJS | Prettier | `esbenp.prettier-vscode` | Format kode |
| NestJS | Vitest | `vitest.explorer` | Menjalankan dan men-debug test Vitest |
| NestJS | Prisma | `Prisma.prisma` | Syntax highlighting dan format `schema.prisma` |
| NestJS | MongoDB for VS Code | `mongodb.mongodb-vscode` | Menjelajah data MongoDB |

Contoh memasang extension umum sekaligus:

```powershell
'ms-azuretools.vscode-containers', 'docker.docker', 'EditorConfig.EditorConfig',
'redhat.vscode-yaml', 'humao.rest-client' | ForEach-Object { code --install-extension $_ }
```

> [!NOTE]
> C# Dev Kit memakai model lisensi yang sama dengan Visual Studio Community: gratis untuk individu, pendidikan, dan open source. Untuk pemakaian di organisasi, cek syaratnya di halaman extension.

---

## 8. Tool fase lanjut

Tool ini baru dipakai di Bagian IV sampai VI. Anda boleh memasangnya nanti saat sampai di modul terkait; skrip cek melaporkannya sebagai opsional.

| Tool | Perintah winget | Alternatif resmi |
|---|---|---|
| k6 | `winget install -e --id GrafanaLabs.k6` | [grafana.com/docs/k6](https://grafana.com/docs/k6/latest/set-up/install-k6/) |
| kubectl | `winget install -e --id Kubernetes.kubectl` | [kubernetes.io/docs/tasks/tools](https://kubernetes.io/docs/tasks/tools/install-kubectl-windows/) |
| Helm | `winget install -e --id Helm.Helm` | [helm.sh/docs/intro/install](https://helm.sh/docs/intro/install/) |
| kind | `winget install -e --id Kubernetes.kind` | [kind.sigs.k8s.io](https://kind.sigs.k8s.io/docs/user/quick-start/#installation) |
| Terraform | `winget install -e --id Hashicorp.Terraform` | [developer.hashicorp.com/terraform/install](https://developer.hashicorp.com/terraform/install) |
| Azure CLI | `winget install -e --id Microsoft.AzureCLI` | [learn.microsoft.com/cli/azure/install-azure-cli-windows](https://learn.microsoft.com/cli/azure/install-azure-cli-windows) |
| Azure Developer CLI | `winget install -e --id Microsoft.Azd` | [learn.microsoft.com/azure/developer/azure-developer-cli/install-azd](https://learn.microsoft.com/azure/developer/azure-developer-cli/install-azd) |
| AWS CLI v2 | `winget install -e --id Amazon.AWSCLI` | [docs.aws.amazon.com/cli](https://docs.aws.amazon.com/cli/latest/userguide/getting-started-install.html) |
| Google Cloud CLI | `winget install -e --id Google.CloudSDK` | [cloud.google.com/sdk/docs/install](https://cloud.google.com/sdk/docs/install) |
| Ollama | `winget install -e --id Ollama.Ollama` | [ollama.com/download](https://ollama.com/download) |

Docker Desktop juga menyediakan cluster Kubernetes bawaan (Settings → Kubernetes). Materi memakai **kind** agar langkahnya sama di semua mesin, tetapi keduanya bisa dipakai.

**Ollama** dipakai di modul 49 (AI/LLM) dan capstone M5 track ASP.NET Core dan Spring Boot sebagai LLM lokal, supaya data latihan tidak keluar dari laptop. Ollama berjalan langsung di Windows, bukan di `infra/docker-compose.yml`. Model berukuran besar butuh RAM dan VRAM GPU yang besar; untuk laptop 16 GB tanpa GPU diskret, pakai model kecil (sekitar 1–4 miliar parameter, versi terkuantisasi) untuk chat dan satu model embedding kecil untuk RAG. Nama model yang dipakai disebutkan di modul 49 dan dicek ulang di [ollama.com/library](https://ollama.com/library) saat modul ditulis. Kalau mesin Anda tidak kuat, pakai penyedia API LLM lewat konfigurasi.

> [!CAUTION]
> **Keamanan:** cloud CLI menyimpan credential di folder profile Anda (`%USERPROFILE%\.azure`, `.aws`, `.config\gcloud`). Jangan pernah meng-commit folder atau file credential tersebut, dan pakai akun dengan hak akses minimum untuk latihan. Aktifkan juga budget alert di akun cloud sebelum mencoba deployment.

---

## 9. Verifikasi akhir dengan cek-lingkungan.ps1

Setelah semua terpasang, **buka terminal baru** di root repository, lalu jalankan skrip cek.

**PowerShell 7:**

```powershell
pwsh -NoProfile -File .\scripts\cek-lingkungan.ps1
```

**Windows PowerShell 5.1:**

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File .\scripts\cek-lingkungan.ps1
```

`-ExecutionPolicy Bypass` hanya berlaku untuk **satu kali jalan** proses itu, tidak mengubah pengaturan ExecutionPolicy mesin Anda. Ini dibutuhkan karena ExecutionPolicy default Windows PowerShell di Windows 11 adalah `Restricted`, yang menolak menjalankan semua skrip `.ps1`. PowerShell 7 memakai `RemoteSigned`, sehingga skrip lokal biasanya bisa langsung dijalankan. Kalau `pwsh` juga menolak menjalankan skrip, tambahkan flag yang sama: `pwsh -NoProfile -ExecutionPolicy Bypass -File .\scripts\cek-lingkungan.ps1`. Kalau repository diunduh sebagai ZIP, file skripnya ditandai berasal dari internet; jalankan `Unblock-File .\scripts\cek-lingkungan.ps1` lebih dulu.

### 9.1 Parameter

| Parameter | Fungsi |
|---|---|
| `-Track Semua` (default) | Semua tool wajib dari ketiga track dianggap wajib |
| `-Track AspNetCore`, `-Track SpringBoot`, `-Track NestJS` | Hanya tool track itu (plus tool umum) yang dianggap wajib; tool track lain tetap ditampilkan sebagai informasi |
| `-TanpaOpsional` | Lewati pemeriksaan tool fase lanjut agar lebih cepat |

Contoh, bila Anda hanya belajar track Spring Boot:

```powershell
pwsh -NoProfile -File .\scripts\cek-lingkungan.ps1 -Track SpringBoot
```

### 9.2 Membaca hasil

Skrip menampilkan tabel dengan kolom Pemeriksaan, Terdeteksi, Minimum, Status, Wajib, Kapan, dan Track, lalu daftar **Catatan** berisi penjelasan dan saran perbaikan.

| Status | Arti |
|---|---|
| `OK` | Ada dan versinya memenuhi minimum |
| `PERLU UPDATE` | Ada, tetapi versinya di bawah minimum |
| `TIDAK ADA` | Tidak ditemukan di PATH |
| `GAGAL` | Ditemukan, tetapi pemeriksaannya gagal (mis. Docker engine tidak berjalan, atau `java` tidak konsisten dengan `JAVA_HOME`) |
| `PERINGATAN` | Tidak memblokir, tetapi perlu diperhatikan (mis. Node.js yang masih Current, belum LTS) |

Selain versi, skrip melakukan beberapa pemeriksaan khusus:

- `dotnet --list-sdks` memuat SDK 10.x.
- `JAVA_HOME` ada, menunjuk ke folder JDK yang valid, dan versinya minimal 25.
- `java` dan `javac` di PATH minimal 25, dan `java` berasal dari folder yang sama dengan `JAVA_HOME`. Skrip juga mendeteksi folder Oracle `javapath` yang mendahului PATH user, dan mencari JDK 25 yang mungkin sudah ada di disk.
- `mvn -v` memakai Java minimal 25.
- Node.js major minimal 26 dan berupa rilis LTS.
- Docker engine benar-benar berjalan (`docker info` berhasil) dan `docker compose` v2 tersedia.

**Exit code** skrip adalah `0` bila semua pemeriksaan wajib lulus dan `1` bila ada yang kurang, sehingga skrip ini juga bisa dipakai di otomasi.

---

## 10. Troubleshooting

**1. Perintah tidak dikenali padahal baru saja dipasang.**
Terminal lama belum membaca PATH baru. Tutup semua terminal **dan** VS Code, lalu buka lagi. Kalau masih gagal, cek apakah folder tool memang ada di PATH dengan `$env:Path -split ';'`. Sebagai upaya terakhir, sign out lalu sign in kembali ke Windows.

**2. `java -version` tetap versi lama.**
Lihat [5.6](#56-jebakan-folder-oracle-javapath-mendahului-path-user). Jalankan `Get-Command java -All | Select-Object Source` untuk melihat `java.exe` mana yang dipakai lebih dulu.

**3. `mvn -v` menunjukkan Java yang berbeda dari `java -version`.**
`mvn` mengikuti `JAVA_HOME`, sedangkan `java` mengikuti PATH. Samakan keduanya: `JAVA_HOME` menunjuk ke JDK 25, dan PATH berisi `%JAVA_HOME%\bin` tanpa didahului folder JDK lain. Error yang khas untuk kasus ini adalah `error: release version 25 not supported` saat kompilasi.

**4. `JAVA_HOME` menunjuk ke folder `bin`.**
`JAVA_HOME` harus berisi folder **root** JDK (yang memuat folder `bin`, `lib`, dan file `release`), misalnya `C:\Program Files\Eclipse Adoptium\jdk-25.0.5.11-hotspot`, bukan `...\bin`. Maven akan menolak dengan pesan bahwa `JAVA_HOME` tidak didefinisikan dengan benar.

**5. `docker info` gagal atau muncul error "cannot connect to the Docker daemon" / "pipe not found".**
Docker Desktop belum berjalan atau masih start. Buka Docker Desktop dan tunggu status **Engine running**. Kalau tetap gagal, jalankan `wsl --update`, lalu `wsl --shutdown`, kemudian jalankan ulang Docker Desktop. Pastikan virtualisasi aktif di BIOS/UEFI (Task Manager → Performance → CPU → Virtualization: Enabled).

**6. Container SQL Server langsung berhenti (exit code 137 atau tidak ada log).**
Hampir selalu karena memori. SQL Server butuh minimal 2 GB. Naikkan `memory` di `.wslconfig` (lihat [3.3](#33-docker-desktop-dengan-wsl2)), matikan profile lain, lalu jalankan ulang. Cek dengan `docker stats` dan `docker logs <nama-container>`.

**7. Port sudah dipakai (`bind: address already in use` / `port is already allocated`).**
Ada aplikasi lain, misalnya PostgreSQL atau SQL Server yang terpasang langsung di Windows, yang memakai port yang sama. Cari prosesnya dengan `Get-NetTCPConnection -LocalPort 5432 | Select-Object OwningProcess`, lalu `Get-Process -Id <PID>`. Hentikan service tersebut atau ubah port di file `.env` folder `infra/`.

**8. `corepack enable` gagal atau `pnpm` tidak ditemukan setelah berganti versi Node.**
Corepack tidak lagi dibundel sejak Node.js 25. Pasang pnpm dengan `winget install -e --id pnpm.pnpm` (lihat [6.3](#63-pnpm)). Kalau sebelumnya Anda memasang pnpm lewat `npm install -g`, pnpm hanya ada di versi Node tempat ia dipasang; ulangi instalasinya setelah `nvm use <versi-baru>`, atau beralih ke versi winget.

Masalah lain yang khas Windows (line ending, panjang path, antivirus yang memperlambat build) akan dibahas di [troubleshooting Windows](05-lampiran/troubleshooting-windows.md) (Fase 8).

---

## 11. Referensi resmi

- [Windows Package Manager (winget)](https://learn.microsoft.com/windows/package-manager/winget/)
- [Repository manifest winget (microsoft/winget-pkgs)](https://github.com/microsoft/winget-pkgs)
- [Install WSL](https://learn.microsoft.com/windows/wsl/install) dan [konfigurasi `.wslconfig`](https://learn.microsoft.com/windows/wsl/wsl-config)
- [Install Docker Desktop on Windows](https://docs.docker.com/desktop/setup/install/windows-install/)
- [SQL Server on Linux: system requirements](https://learn.microsoft.com/sql/linux/sql-server-linux-setup)
- [Download .NET 10](https://dotnet.microsoft.com/download/dotnet/10.0) dan [dokumentasi `global.json`](https://learn.microsoft.com/dotnet/core/tools/global-json)
- [Eclipse Temurin: instalasi di Windows](https://adoptium.net/installation/windows/)
- [Apache Maven: download](https://maven.apache.org/download.cgi) dan [Maven Wrapper](https://maven.apache.org/tools/wrapper/)
- [nvm-windows](https://github.com/nvm-windows/nvm) dan [dokumentasinya](https://docs.nvm-windows.com/)
- [Node.js release schedule](https://nodejs.org/en/about/previous-releases)
- [Repository Corepack](https://github.com/nodejs/corepack)
- [pnpm: instalasi](https://pnpm.io/installation)
- [C# Dev Kit](https://marketplace.visualstudio.com/items?itemName=ms-dotnettools.csdevkit), [Extension Pack for Java](https://marketplace.visualstudio.com/items?itemName=vscjava.vscode-java-pack), [Spring Boot Extension Pack](https://marketplace.visualstudio.com/items?itemName=vmware.vscode-boot-dev-pack), [Container Tools](https://marketplace.visualstudio.com/items?itemName=ms-azuretools.vscode-containers)
