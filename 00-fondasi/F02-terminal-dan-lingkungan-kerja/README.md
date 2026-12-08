# F02 · Terminal & lingkungan kerja

> **Bagian:** 00 · Fondasi bersama · **Level:** Pemula · **Estimasi:** ±3 jam
>
> **Prasyarat:** [F01 · Cara kerja komputer & program](../F01-cara-kerja-komputer-dan-program/README.md), serta PowerShell 7, Git (yang membawa Git Bash), dan VS Code sesuai [SETUP.md](../../SETUP.md) bagian 2 dan 3

Hampir semua pekerjaan backend, mulai dari membuat project sampai membaca log (catatan kejadian) server, melibatkan perintah teks. Modul ini membuat Anda terbiasa dengan terminal dan paham dari mana komputer menemukan perintah yang Anda ketik.

## Tujuan pembelajaran

Setelah menyelesaikan modul ini, Anda dapat:

1. Menavigasi folder dan mengelola file di PowerShell dan bash, serta menggabungkan perintah dengan pipe.
2. Membedakan path absolut dan relatif, lalu menulis skrip yang tidak bergantung pada folder tempat ia dipanggil.
3. Membaca dan mengubah environment variable pada scope process, serta menjelaskan pewarisannya.
4. Men-debug kasus "perintah tidak dikenali" atau "versinya salah" dengan memeriksa `PATH`.
5. Membedakan package manager OS dan version manager, dan memutuskan kapan memakai WSL2.
6. Menyiapkan VS Code dengan extension yang relevan untuk ketiga track.

## Konsep

### Masalah yang diselesaikan

Bayangkan hari pertama Anda di sebuah tim. Petunjuk di repository (folder project yang riwayatnya dilacak Git, dibahas di F03) berbunyi: pasang runtime versi tertentu, set `APP_PORT`, jalankan skrip persiapan, lalu start aplikasi. Anda menyalin perintahnya dan mendapat tiga masalah berturut-turut:

- perintahnya "tidak dikenali", padahal program sudah dipasang;
- skripnya jalan di laptop rekan, tetapi di laptop Anda file konfigurasinya "tidak ditemukan";
- aplikasinya jalan, tetapi memakai versi runtime yang lama.

Ketiganya bukan masalah kode. Penyebabnya ada di **lingkungan kerja**: shell yang dipakai, folder tempat perintah dijalankan, environment variable, dan urutan `PATH`. Kalau empat hal itu Anda pahami, banyak masalah "di laptop saya tidak jalan" bisa Anda lacak sendiri.

Server production juga umumnya dikelola tanpa tampilan grafis. Anda berinteraksi dengannya lewat perintah, dan pipeline CI/CD (otomasi build dan deploy) pada dasarnya menjalankan daftar perintah di mesin lain.

### Terminal, shell, dan perintah

Tiga istilah ini sering tertukar:

- **Terminal** adalah aplikasi berjendela tempat Anda mengetik dan membaca teks, misalnya Windows Terminal atau panel terminal di VS Code.
- **Shell** adalah program di dalam terminal yang menafsirkan ketikan Anda lalu menjalankannya, misalnya PowerShell atau bash.
- **Perintah** adalah apa yang Anda minta jalankan: bisa bagian dari shell itu sendiri, bisa program terpisah seperti `git` atau `node`.

```mermaid
flowchart LR
    U[Anda] --> T[Terminal]
    T --> S[Shell: PowerShell atau bash]
    S --> B[Perintah milik shell]
    S --> P[Program lain: git, node, java]
```

Di Windows Anda akan bertemu dua keluarga shell:

| Shell | Dipakai di mana | Dari mana |
|---|---|---|
| PowerShell 7 (`pwsh`) | Shell utama materi ini | Dipasang sesuai SETUP.md |
| bash | Server Linux, container (lingkungan terisolasi untuk menjalankan aplikasi, dibahas di F08), banyak skrip CI | Git Bash (ikut Git) atau WSL |

Anda perlu keduanya. Laptop Anda Windows, tetapi aplikasi yang Anda buat sering berjalan di Linux, dan banyak contoh di internet ditulis untuk bash. Windows juga masih membawa Windows PowerShell 5.1 (`powershell.exe`), yang berbeda dari PowerShell 7 (`pwsh.exe`).

Perintah bawaan PowerShell disebut **cmdlet** dan namanya berpola kata kerja dan kata benda: `Get-ChildItem`, `Set-Location`, `Copy-Item`. Namanya panjang, tetapi bisa ditebak. PowerShell juga menyediakan **alias**, yaitu nama pendek untuk sebuah cmdlet, misalnya `ls`, `cd`, `cat`, `cp`, `mv`, `rm`, dan `pwd`.

> [!NOTE]
> Alias membuat perintah PowerShell terlihat sama dengan bash, tetapi opsinya tidak sama. `ls -la` dan `rm -rf` adalah sintaks bash dan tidak berlaku di PowerShell. Di skrip, tulis nama cmdlet lengkap agar maksudnya jelas.

### Navigasi dan operasi file

Shell selalu "berada" di satu folder, yang disebut **working directory**. Perintah yang menyebut nama file tanpa keterangan lokasi akan mencarinya di folder itu.

| Tujuan | PowerShell | bash |
|---|---|---|
| Lihat folder sekarang | `Get-Location` | `pwd` |
| Pindah folder | `Set-Location docs` | `cd docs` |
| Naik satu tingkat | `Set-Location ..` | `cd ..` |
| Lihat isi folder | `Get-ChildItem` | `ls -la` |
| Buat folder | `New-Item -ItemType Directory docs` | `mkdir docs` |
| Tulis (menimpa) | `Set-Content a.txt 'teks'` | `echo 'teks' > a.txt` |
| Tambah di akhir | `Add-Content a.txt 'teks'` | `echo 'teks' >> a.txt` |
| Baca file | `Get-Content a.txt` | `cat a.txt` |
| Salin | `Copy-Item a.txt b.txt` | `cp a.txt b.txt` |
| Pindah atau ganti nama | `Move-Item a.txt b.txt` | `mv a.txt b.txt` |
| Hapus file | `Remove-Item a.txt` | `rm a.txt` |
| Hapus folder beserta isinya | `Remove-Item docs -Recurse` | `rm -r docs` |

Contoh kecil di PowerShell. Jalankan di folder latihan milik Anda, bukan di dalam repository. `$HOME` berisi path folder home Anda, jadi dua perintah ini menyiapkan folder `latihan` di sana lalu masuk ke dalamnya:

```powershell
New-Item -ItemType Directory -Force $HOME\latihan | Out-Null
Set-Location $HOME\latihan
```

`-Force` pada folder berarti tidak error bila folder itu sudah ada. `| Out-Null` membuang keluaran perintah agar layar tidak penuh. Sekarang buat beberapa file:

```powershell
New-Item -ItemType Directory catatan | Out-Null
Set-Location catatan
Set-Content hari-1.txt 'belajar terminal'
Add-Content hari-1.txt 'belajar pipe'
Copy-Item hari-1.txt hari-2.txt
Move-Item hari-2.txt arsip.txt
Get-ChildItem -Name
Set-Location ..
```

```text
arsip.txt
hari-1.txt
```

Versi bash-nya, dijalankan di folder yang belum berisi `catatan`:

```bash
mkdir catatan
cd catatan
echo 'belajar terminal' > hari-1.txt
echo 'belajar pipe' >> hari-1.txt
cp hari-1.txt hari-2.txt
mv hari-2.txt arsip.txt
ls
cd ..
```

Dua kebiasaan yang menghemat banyak waktu: tekan **Tab** untuk melengkapi nama file atau perintah, dan tekan **panah atas** untuk memanggil perintah sebelumnya. Kalau sebuah program terus berjalan dan Anda ingin menghentikannya, tekan **Ctrl+C**.

> [!CAUTION]
> **Keamanan:** perintah hapus di terminal tidak memindahkan file ke Recycle Bin. Sebelum menghapus folder, cek posisi Anda dengan `Get-Location`. Di PowerShell, tambahkan `-WhatIf` untuk melihat apa yang akan dihapus tanpa benar-benar menghapusnya.

```powershell
Remove-Item catatan -Recurse -WhatIf
```

Keluarannya diawali `What if:` dan menyebut folder sasarannya. Folder `catatan` tetap ada.

### Path absolut dan relatif

**Path** adalah alamat sebuah file atau folder. Ada dua jenis:

- **Path absolut** ditulis lengkap dari akar, sehingga artinya sama dari mana pun dibaca. Contoh Windows: `C:\Users\budi\proyek\app.txt`. Contoh Linux: `/home/budi/proyek/app.txt`.
- **Path relatif** dihitung dari working directory. Contoh: `data\akses.csv` atau `..\README.md`.

Tiga simbol yang perlu Anda hafal: `.` berarti folder sekarang, `..` berarti folder induk, dan `~` berarti folder home Anda.

| | Windows (PowerShell) | Linux dan Git Bash |
|---|---|---|
| Pemisah folder | `\` (`/` umumnya juga diterima) | `/` |
| Akar | huruf drive, `C:\` | `/` |
| Drive C di shell lain | `C:\Users` | Git Bash: `/c/Users`; WSL: `/mnt/c/Users` |
| Huruf besar/kecil | umumnya tidak dibedakan | dibedakan di Linux |

Baris terakhir sering menjebak. File bernama `App.txt` bisa dibuka dengan nama `app.txt` di Windows, tetapi tidak di Linux. Kode yang lolos di laptop Anda lalu gagal di server bisa disebabkan hal sesederhana ini.

Satu hal yang paling sering disalahpahami: **path relatif di dalam skrip tidak dihitung dari lokasi skripnya**, melainkan dari working directory orang yang menjalankannya. Kita buktikan di bagian Praktik.

### Pipe: merangkai perintah

Misalkan Anda punya file log dan ingin tahu endpoint (alamat sebuah fitur di server, misalnya `/api/booking`) mana yang paling sering error. Anda bisa membaca ribuan baris satu per satu, atau merangkai beberapa perintah kecil. **Pipe** (karakter `|`) mengirim keluaran perintah di kiri menjadi masukan perintah di kanan.

Ada perbedaan mendasar antara dua shell:

- Di **bash**, yang mengalir lewat pipe adalah **teks**. Perintah berikutnya harus memotong teks itu, misalnya dengan mengambil kolom keempat.
- Di **PowerShell**, antar-cmdlet yang mengalir adalah **object** dengan property bernama. Anda cukup menyebut `Length` atau `Name`, tanpa menghitung posisi kolom.

Dengan folder `catatan` dari contoh sebelumnya:

```powershell
Get-ChildItem .\catatan -File | Sort-Object Name | Select-Object Name, Length
```

```text
Name       Length
----       ------
arsip.txt      32
hari-1.txt     32
```

`Get-ChildItem` menghasilkan object file, `Sort-Object` mengurutkannya berdasarkan property `Name`, dan `Select-Object` memilih property yang ditampilkan. `Length` adalah ukuran file dalam byte.

Padanan di bash untuk menyaring baris teks memakai `grep`, perintah yang hanya meloloskan baris berisi kata yang dicari:

```bash
cat catatan/hari-1.txt | grep pipe
```

```text
belajar pipe
```

Program biasa seperti `git` atau `node` tidak mengenal object PowerShell. Saat keluarannya masuk ke cmdlet, Anda menerimanya sebagai teks.

### Exit code: berhasil atau gagal

Setiap program yang selesai mengembalikan sebuah angka bernama **exit code**. Konvensinya: `0` berarti berhasil, selain `0` berarti gagal. Angka inilah yang dibaca CI/CD untuk memutuskan apakah pipeline berlanjut.

Di PowerShell, exit code program terakhir ada di `$LASTEXITCODE`. Di bash, ada di `$?`. Contoh berikut memakai Node.js, yang sudah Anda pasang di F01, untuk sengaja keluar dengan kode 3.

```powershell
node -p "process.exit(3)"
$LASTEXITCODE
```

```text
3
```

```bash
node -p "process.exit(3)"
echo $?
```

```text
3
```

### Dasar menulis skrip

Mengetik perintah satu per satu rawan terlewat saat langkahnya banyak. **Skrip** adalah file teks berisi perintah yang dijalankan berurutan: `.ps1` untuk PowerShell dan `.sh` untuk bash. Skrip di modul ini hanya butuh beberapa bahan. Coba ketik di PowerShell:

```powershell
$nama = 'gudang'                          # variabel: nama untuk menyimpan nilai
"layanan-$nama"                           # kutip ganda mengisi variabel; kutip tunggal tidak
$folder = Join-Path $HOME $nama           # menggabungkan potongan path
if (-not (Test-Path $folder)) { 'belum ada' } else { 'sudah ada' }
foreach ($item in 'src', 'docs') { "folder: $item" }
function Get-Salam($siapa) { "halo $siapa" }
Get-Salam 'Budi'
```

`if` memilih berdasarkan kondisi, `foreach` mengulang untuk setiap nilai, dan `function` memberi nama pada sekumpulan perintah. `Test-Path` menjawab apakah sebuah path ada. Perbandingan ditulis dengan `-eq` (sama), `-ne` (tidak sama), `-lt` (lebih kecil), `-gt` (lebih besar), dan `-ge` (lebih besar atau sama).

Di dalam file skrip, blok `param(...)` di bagian atas menerima masukan, misalnya `param([string]$Nama)` yang diisi lewat `.\skrip.ps1 -Nama git`. Perintah `exit 1` mengakhiri skrip dengan exit code 1.

Di bash, padanannya adalah `nama='gudang'` (tanpa spasi di sekitar `=`), `if [[ -d "$folder" ]]; then ...; fi`, `for item in src docs; do ...; done`, `salam() { echo "halo $1"; }`, dan `exit 1`. `$1` berarti argumen pertama. Baris pertama file `.sh`, `#!/usr/bin/env bash`, menyatakan bahwa file itu dijalankan oleh bash.

### Environment variable

Aplikasi yang sama perlu berjalan di laptop, server uji, dan production dengan alamat database yang berbeda. Menulis nilai itu langsung di kode berarti mengubah kode setiap pindah tempat, dan berisiko ikut meng-commit password.

**Environment variable** menyelesaikannya: pasangan nama dan nilai berupa teks yang dimiliki sebuah **process** (program yang sedang berjalan, lihat F01). Aplikasi membacanya saat berjalan. Contohnya `APP_PORT=8080` atau `PATH`.

```powershell
$env:SAPAAN = 'halo'
node -p "process.env.SAPAAN"
$env:SAPAAN = $null
node -p "process.env.SAPAAN"
```

```text
halo
undefined
```

Di bash, `export` membuat variabel ikut diwariskan ke program yang dijalankan sesudahnya:

```bash
export SAPAAN='halo'
node -p "process.env.SAPAAN"
unset SAPAAN
```

Aturan pewarisannya:

1. Process anak menerima **salinan** environment variable milik induknya saat dijalankan.
2. Perubahan di anak tidak pernah naik ke induk.
3. Perubahan di induk setelah anak berjalan tidak sampai ke anak tersebut.

Di Windows ada tiga **scope**, yaitu jangkauan berlakunya sebuah nilai. **Process** hanya berlaku di process itu dan hilang saat ditutup. **User** tersimpan permanen untuk akun Anda. **Machine** (system) berlaku untuk semua akun dan mengubahnya butuh hak Administrator. Menulis `$env:NAMA = 'nilai'` hanya mengubah scope process, sehingga aman untuk bereksperimen. Seluruh contoh di modul ini memakai scope tersebut. Pengaturan permanen, misalnya `JAVA_HOME`, dibahas di [SETUP.md](../../SETUP.md).

### PATH: dari mana perintah ditemukan

Saat Anda mengetik `node`, shell tidak menggeledah seluruh disk. Ia memeriksa daftar folder di environment variable bernama **`PATH`**, satu per satu dari depan, lalu menjalankan file cocok yang **pertama** ditemukan.

```mermaid
flowchart TD
    A[Anda mengetik: node] --> B{Alias, function, atau perintah bawaan shell?}
    B -- ya --> C[Jalankan itu]
    B -- tidak --> D[Periksa folder PATH berikutnya]
    D --> E{Ada file bernama node?}
    E -- ya --> F[Jalankan, pencarian berhenti]
    E -- tidak, masih ada folder --> D
    E -- tidak, folder habis --> G[Error: perintah tidak dikenali]
```

Di Windows folder dipisah dengan `;`, di Linux dan Git Bash dengan `:`. Perintah untuk memeriksanya di PowerShell:

```powershell
$env:PATH -split ';'    # pecah teks di setiap ; menjadi satu folder per baris
Get-Command node -All
```

Di Git Bash:

```bash
echo "$PATH" | tr ':' '\n'
type -a node
```

`tr ':' '\n'` mengganti setiap `:` menjadi baris baru. `Get-Command -All` dan `type -a` menampilkan semua kandidat sesuai prioritas. Yang pertama adalah yang dipakai.

Di Windows, PowerShell juga mencoba ekstensi seperti `.exe` dan `.cmd` (daftarnya ada di variabel `PATHEXT`), sehingga Anda tidak perlu mengetiknya. Git Bash berbeda: ia hanya melengkapi `.exe` secara otomatis. File `.cmd` atau `.bat` harus Anda ketik beserta ekstensinya, misalnya `alat.cmd`.

Satu pengaman yang sering membingungkan pemula: **PowerShell dan bash tidak mencari program di folder sekarang**, kecuali folder itu ada di `PATH`. Untuk menjalankan skrip di folder sekarang, sebut path-nya, misalnya `.\uji.ps1` di PowerShell atau `./uji.sh` di bash. Mengetik `uji.ps1` saja menghasilkan error "is not recognized". Alasannya keamanan: orang tidak bisa menyelipkan file bernama `git` di sebuah folder lalu berharap Anda menjalankannya tanpa sadar.

### Package manager OS dan version manager

Memasang tool dengan mencari situs, mengunduh installer, lalu mengklik "Next" sulit diulang dan rawan salah unduh. Ada dua jenis tool yang membantu, dengan tugas berbeda.

**Package manager** OS memasang, memperbarui, dan menghapus aplikasi lewat perintah. Di Windows namanya **winget**; di Ubuntu namanya `apt`. Package manager untuk library di dalam project, seperti NuGet, Maven, atau pnpm, adalah hal lain yang dibahas di tiap track.

```powershell
winget --version
winget search git
winget show -e --id Git.Git
winget list
winget upgrade
```

`search` mencari package, `show` menampilkan detailnya, `list` menampilkan yang terpasang, dan `upgrade` tanpa argumen menampilkan yang punya versi baru. Pemasangan memakai `winget install -e --id <ID-paket>`; opsi `-e` meminta pencocokan ID persis. Daftar ID untuk materi ini ada di SETUP.md. Anda tidak perlu memasang apa pun lagi untuk modul ini.

**Version manager** menjawab masalah lain: project lama butuh runtime versi 21, project baru butuh versi 25. Version manager menyimpan beberapa versi berdampingan dan memilih mana yang aktif, misalnya dengan mengatur `PATH`, environment variable, atau perantara kecil yang ada di `PATH`: shim (program kecil yang meneruskan panggilan ke versi terpilih) atau tautan folder (folder yang menunjuk ke folder lain). Dasarnya adalah konsep di bagian sebelumnya.

| Runtime | Windows | Linux, macOS, WSL | Catatan |
|---|---|---|---|
| Node.js | nvm-windows | nvm (`nvm-sh`) | Dua project terpisah dengan nama mirip; perintahnya mirip, tidak identik |
| JDK (Java) | Ganti `JAVA_HOME` (SETUP.md 5.5) | SDKMAN! | SDKMAN! berjalan di bash atau zsh; di Windows paling nyaman lewat WSL |
| .NET SDK | Beberapa SDK terpasang berdampingan | sama | Versi per project dipilih dengan file `global.json` |

Contoh perintah nvm-windows yang akan Anda pakai di track NestJS:

```powershell
nvm install 26
nvm use 26
node -v
```

Perhatikan jangkauannya. Di nvm-windows, `nvm use` mengganti versi **default**, sehingga terminal lain ikut terpengaruh. Di nvm-sh, `nvm use` hanya berlaku untuk terminal tempat Anda mengetiknya.

Padanan SDKMAN! di dalam WSL. Ganti `VERSI` dengan salah satu ID dari daftar:

```bash
sdk list java            # lihat versi yang tersedia
sdk install java VERSI   # unduh dan pasang
sdk use java VERSI       # hanya untuk terminal ini
sdk default java VERSI   # untuk terminal baru
```

Banyak tool mendukung file penanda versi di root project: `.nvmrc` untuk nvm-sh (nvm-windows 2.x juga bisa membacanya dalam mode shim), `.sdkmanrc` untuk SDKMAN!, dan `global.json` untuk .NET. File itu di-commit, sehingga versi yang dipakai tim tercatat di repository, bukan di ingatan orang.

### WSL2 dan kapan memakainya

**WSL** (Windows Subsystem for Linux) menjalankan Linux di dalam Windows. Versi keduanya, **WSL2**, memakai kernel (inti sistem operasi) Linux asli di dalam virtual machine (komputer tiruan yang berjalan di dalam komputer Anda) ringan yang dikelola Windows. Anda mendapat bash, `apt`, dan perilaku Linux tanpa dual boot (memasang dua sistem operasi lalu memilih salah satu saat komputer menyala).

```powershell
wsl -l -v
```

Contoh keluaran (milik Anda bisa berbeda):

```text
  NAME              STATE           VERSION
* Ubuntu            Running         2
  docker-desktop    Running         2
```

Kolom `VERSION` sebaiknya `2`. Tanda `*` menunjukkan distribusi default. Entri `docker-desktop` dibuat Docker Desktop untuk engine-nya, bukan tempat Anda bekerja.

Kapan memakai apa:

| Situasi | Pilihan |
|---|---|
| Belajar .NET, Java, atau Node.js sehari-hari | Windows + PowerShell sudah cukup |
| Menjalankan Docker Desktop | WSL2 sebagai backend |
| Skrip atau tool hanya tersedia untuk Linux | WSL2 |
| Mereproduksi bug yang hanya muncul di Linux (huruf besar/kecil, line ending atau penanda akhir baris) | WSL2 atau container |
| Menjalankan skrip bash kecil | Git Bash cukup |

**Git Bash bukan Linux.** Ia menyediakan bash dan sejumlah tool Unix yang berjalan di atas Windows. Program yang Anda panggil darinya, seperti `node.exe`, tetap program Windows.

Kalau Anda memakai WSL2 untuk sebuah project dengan tool Linux, simpan file project di filesystem Linux (misalnya `~/proyek`), bukan di `/mnt/c/...`. Akses file lintas sistem operasi di WSL2 lebih lambat, dan terasa saat build atau memasang banyak dependency (library yang dibutuhkan project). Sebaliknya, kalau Anda bekerja dengan tool Windows, simpan di drive Windows. Ingat juga bahwa WSL2 punya instalasi tool, `PATH`, dan environment variable sendiri: Node.js yang terpasang di Windows berbeda dari Node.js di dalam WSL.

Kalau WSL belum ada, ikuti SETUP.md bagian 3.3.

### VS Code dan extension

VS Code adalah code editor (aplikasi untuk menulis kode) yang cukup untuk ketiga track. Kemampuannya per bahasa datang dari **extension**, yaitu tambahan yang Anda pasang. Beberapa perintah yang berguna:

```powershell
code .
code --list-extensions
code --install-extension ms-vscode.PowerShell
```

Perintah pertama membuka folder sekarang. Biasakan membuka **folder project**, bukan file lepas, karena terminal terintegrasi (Ctrl+`) akan mulai dari folder tersebut dan extension bisa membaca konfigurasi project.

| Untuk | Extension (ID) | Kegunaan |
|---|---|---|
| Umum | `EditorConfig.EditorConfig` | Mengikuti aturan format di `.editorconfig` |
| Umum | `ms-vscode.PowerShell` | IntelliSense (saran kode otomatis) dan debugger (alat menjalankan kode langkah demi langkah) untuk skrip `.ps1` |
| Umum | `ms-azuretools.vscode-containers` | Mengelola container |
| Umum | `humao.rest-client` | Mengirim request HTTP dari file `.http` |
| Umum (opsional) | `ms-vscode-remote.remote-wsl` | Mengedit project di dalam WSL |
| ASP.NET Core | `ms-dotnettools.csdevkit` | Solution explorer, test, debugging C# |
| Spring Boot | `vscjava.vscode-java-pack`, `vmware.vscode-boot-dev-pack` | Java, Maven, dan Spring |
| NestJS | `dbaeumer.vscode-eslint`, `esbenp.prettier-vscode` | Linting (pemeriksaan otomatis atas pola kode yang bermasalah) dan format TypeScript |

Daftar lengkapnya, termasuk extension database, ada di [SETUP.md bagian 7](../../SETUP.md#7-extension-vs-code-per-track). Pasang yang dibutuhkan track Anda saja. Extension berjalan dengan hak yang sama seperti VS Code, jadi periksa nama publisher sebelum memasang.

Sebuah project bisa menyarankan extension lewat file `.vscode/extensions.json`. Contohnya ada di [kode/.vscode/extensions.json](kode/.vscode/extensions.json); VS Code menawarkannya saat folder `kode` dibuka sebagai workspace.

Dengan extension WSL, Anda menjalankan `code .` dari terminal WSL. Jendela editor tetap di Windows, sedangkan terminal, debugger, dan sebagian besar extension berjalan di Linux.

## Praktik

Semua file ada di folder [kode](kode/README.md). Skripnya hanya menulis ke folder sementara dan tidak mengubah pengaturan permanen.

### Langkah 1 · Menyiapkan terminal

Buka PowerShell 7, pindah ke folder modul ini dengan `Set-Location` diikuti path-nya (beri tanda kutip bila mengandung spasi), lalu masuk ke `kode`:

```powershell
$PSVersionTable.PSVersion
Set-Location .\kode
```

Angka `Major` harus 7. Untuk bash, buka profile (pilihan jenis shell) **Git Bash** di Windows Terminal atau VS Code, lalu `cd` ke folder yang sama.

Kalau PowerShell menolak menjalankan skrip, penyebabnya **execution policy**, aturan tentang skrip mana yang boleh dijalankan. Untuk sekali jalan tanpa mengubah pengaturan mesin:

```powershell
pwsh -NoProfile -ExecutionPolicy Bypass -File .\navigasi.ps1
```

Lakukan hanya untuk skrip yang sudah Anda baca. Execution policy adalah pengaman dari ketidaksengajaan, bukan pelindung dari penyerang. Di laptop kantor, policy yang diatur lewat Group Policy tidak bisa dikalahkan parameter ini; tanyakan ke tim IT.

### Langkah 2 · Navigasi dan file dalam satu skrip

```powershell
.\navigasi.ps1
```

```text
docs\catatan.txt
src\arsip.txt
baris pertama
baris kedua
```

Bagian inti skripnya:

```powershell
# File: kode/navigasi.ps1
Push-Location $kerja
try {
    New-Item -ItemType Directory -Path src, docs | Out-Null
    Set-Content -Path docs/catatan.txt -Value 'baris pertama'
    Add-Content -Path docs/catatan.txt -Value 'baris kedua'
    Copy-Item docs/catatan.txt src/salinan.txt
    Rename-Item src/salinan.txt arsip.txt
    Get-ChildItem -Recurse -File -Name | Sort-Object
    Get-Content src/arsip.txt
}
finally {
    # Kembali ke folder semula, walaupun ada error di atas
    Pop-Location
}
```

`Push-Location` berpindah folder sambil mengingat asalnya, dan `Pop-Location` kembali ke sana. Jalankan juga `./navigasi.sh` di Git Bash: isinya sama, dengan path berpemisah `/` dan diawali `./`.

### Langkah 3 · Menganalisis log dengan pipe

File [kode/data/akses.csv](kode/data/akses.csv) berisi log request fiktif dengan kolom `waktu,method,path,status,durasi_ms`. Setiap baris mewakili satu request (permintaan ke server), dan `status` adalah kode angka hasilnya. Kita ingin menghitung kegagalan server (status 500 ke atas, dibahas di F04) per path.

```powershell
# File: kode/analisis-akses.ps1
Import-Csv $berkas |
    Where-Object { [int]$_.status -ge 500 } |
    Group-Object path |
    Sort-Object -Property @{ Expression = 'Count'; Descending = $true }, Name |
    ForEach-Object { '{0} {1}' -f $_.Count, $_.Name }
```

Baca dari atas: ubah tiap baris CSV menjadi object, saring yang gagal, kelompokkan per `path`, urutkan, lalu format. `$_` berarti object yang sedang diproses. `[int]` mengubah teks menjadi angka, diperlukan karena nilai dari CSV berupa teks. `-f` mengisi `{0}` dan `{1}` dengan nilai di sebelah kanannya, dan `@{ ... }` di `Sort-Object` meminta `Count` diurutkan dari yang terbesar.

```bash
# File: kode/analisis-akses.sh
awk -F, 'NR > 1 && $4 >= 500 { print $3 }' "$berkas" |
    sort |
    uniq -c |
    sort -k1,1nr -k2 |
    awk '{ print $1, $2 }'
```

Versi bash memakai `awk`, perintah pengolah teks per kolom. `-F,` memisahkan kolom di setiap koma dan `NR > 1` melewati baris judul. Ia bekerja dengan posisi kolom: `$4` adalah status, `$3` adalah path. `uniq -c` hanya menghitung baris kembar yang berurutan, karena itu ada `sort` sebelumnya. Kedua skrip menghasilkan:

```text
2 /api/laporan
1 /api/booking
```

> [!TIP]
> Bangun pipeline sedikit demi sedikit. Jalankan satu tahap, lihat hasilnya, baru tambahkan tahap berikutnya.

### Langkah 4 · Membuktikan jebakan path relatif

Folder `kode/konfigurasi` berisi `app.txt` dan dua skrip PowerShell pembacanya:

```powershell
# File: kode/konfigurasi/baca-salah.ps1
Get-Content app.txt -ErrorAction Stop
```

```powershell
# File: kode/konfigurasi/baca-benar.ps1
Get-Content (Join-Path $PSScriptRoot 'app.txt') -ErrorAction Stop
```

Jalankan keduanya dari folder `kode`, bukan dari `kode/konfigurasi`:

```powershell
.\konfigurasi\baca-salah.ps1
.\konfigurasi\baca-benar.ps1
```

Yang pertama gagal dengan pesan `Cannot find path`, dan path yang disebut berakhiran `kode\app.txt`. Ia mencari di `kode`, bukan di `kode\konfigurasi`. Yang kedua berhasil. `Join-Path` menggabungkan folder skrip dengan nama file:

```text
nama=layanan-booking
port=8080
```

`$PSScriptRoot` berisi folder tempat skrip berada. Padanan bash yang lazim adalah `dirname "$0"`, yaitu bagian folder dari path skrip yang sedang berjalan. Bentuk `$( ... )` menyisipkan keluaran sebuah perintah ke dalam perintah lain:

```bash
# File: kode/konfigurasi/baca-benar.sh
cat "$(dirname "$0")/app.txt"
```

### Langkah 5 · Mengamati pewarisan environment variable

```powershell
.\env-proses.ps1
```

```text
induk : Development
anak  : Development
anak  : Production
induk : Development
```

Process anak menerima `Development`, mengubahnya menjadi `Production`, tetapi induk tidak terpengaruh. Di Git Bash, `./env-proses.sh` menambahkan satu pola berguna, yaitu variabel yang berlaku untuk satu perintah saja:

```bash
# File: kode/env-proses.sh
APP_ENV=Staging bash -c 'echo "sekali: $APP_ENV"'
echo "induk : $APP_ENV"
```

Dua baris terakhir keluarannya:

```text
sekali: Staging
induk : Development
```

### Langkah 6 · Membuktikan urutan PATH

Skrip `urutan-path.ps1` membuat dua folder, `v1` dan `v2`, yang masing-masing berisi perintah bernama `sapa`. Lalu ia menukar urutan keduanya di `PATH`.

```powershell
# File: kode/urutan-path.ps1
$pathAsli = $env:PATH
try {
    $env:PATH = (Join-Path $akar 'v1') + ';' + (Join-Path $akar 'v2') + ';' + $pathAsli
    sapa
    $env:PATH = (Join-Path $akar 'v2') + ';' + (Join-Path $akar 'v1') + ';' + $pathAsli
    sapa
    (Get-Command sapa -All).Count
}
finally {
    $env:PATH = $pathAsli
}
```

```powershell
.\urutan-path.ps1
```

```text
halo dari v1
halo dari v2
2
```

Perintahnya sama, hasilnya berbeda, hanya karena urutan folder. Blok `finally` mengembalikan `PATH` seperti semula. Alasannya dibahas di bagian Kesalahan umum.

### Menjalankan dan menguji

Dari folder `kode`, di PowerShell:

```powershell
.\uji.ps1
```

```text
LULUS  navigasi
LULUS  analisis-akses
LULUS  env-proses
LULUS  urutan-path
LULUS  baca-benar
LULUS  baca-salah gagal dari folder lain
```

Skrip bash bisa diuji dari Git Bash dengan `./uji.sh`, atau dari PowerShell dengan menyebut lokasi Git Bash secara lengkap. Operator `&` menjalankan program yang path-nya ditulis sebagai teks:

```powershell
& 'C:\Program Files\Git\bin\bash.exe' ./uji.sh
```

```text
LULUS  navigasi
LULUS  analisis-akses
LULUS  env-proses
LULUS  urutan-path
LULUS  baca-benar
```

## Konvensi & best practice production

**Simpan langkah yang diulang sebagai skrip di repository.** Perintah yang hanya ada di riwayat terminal seseorang akan hilang. Skrip bisa di-review, diperbaiki, dan dijalankan CI.

**Tulis skrip yang gagal dengan jelas.** Skrip yang terus berjalan setelah satu langkah gagal bisa men-deploy hasil build yang rusak.

- PowerShell: `$ErrorActionPreference = 'Stop'` menghentikan skrip saat cmdlet error. Untuk program eksternal, periksa `$LASTEXITCODE` setelah memanggilnya.
- bash: mulai dengan `set -euo pipefail`. `-e` berhenti saat perintah gagal, `-u` menganggap variabel yang belum diisi sebagai error, dan `pipefail` membuat pipeline gagal bila salah satu tahapnya gagal. Tanpa `pipefail`, status pipeline hanya mengikuti perintah terakhir. Opsi `-e` punya pengecualian (misalnya di dalam kondisi `if`), jadi ia membantu, bukan menggantikan pemeriksaan.

**Hitung path dari lokasi skrip** (`$PSScriptRoot` atau `dirname "$0"`), kecuali skrip memang dirancang bekerja pada folder pengguna.

**Baca konfigurasi dari environment variable**, dengan default yang aman untuk development dan validasi di awal. Aplikasi yang langsung berhenti dengan pesan "APP_PORT tidak valid" jauh lebih mudah diperbaiki daripada yang error samar sejam kemudian. Latihan 3 membangun pola ini.

**Dokumentasikan dan pin versi.** Catat versi runtime di file penanda versi dan README, bukan hanya "pakai yang terbaru".

> [!IMPORTANT]
> **Di production:** server dan container tidak memakai `PATH`, alias, atau profile shell (skrip pengaturan yang dimuat saat shell dibuka) milik laptop Anda. Skrip otomasi harus menyatakan kebutuhannya sendiri, memakai versi tool yang di-pin, dan tidak bergantung pada alias. Jalankan `pwsh` di CI dengan `-NoProfile` agar profile di mesin tersebut tidak memengaruhi hasil.

> [!CAUTION]
> **Keamanan:** secret yang diketik sebagai bagian perintah bisa tersimpan di riwayat shell, dan environment variable bisa ikut tercetak bila skrip atau aplikasi menumpahkan seluruh environment ke log. Jangan mencetak seluruh environment di CI, dan jangan meng-commit file `.env` (file berisi daftar `NAMA=nilai`) dengan secret asli, misalnya password.

## Kesalahan umum (anti-pattern)

### 1. Bergantung pada working directory

```powershell
# File: kode/konfigurasi/baca-salah.ps1
Get-Content app.txt -ErrorAction Stop
```

Akibatnya: skrip berhasil hanya kalau Anda kebetulan berada di folder `konfigurasi`. Dari tempat lain, termasuk dari CI atau penjadwal tugas, ia gagal atau, lebih buruk, membaca file `app.txt` yang lain.

```powershell
# File: kode/konfigurasi/baca-benar.ps1
Get-Content (Join-Path $PSScriptRoot 'app.txt') -ErrorAction Stop
```

### 2. Mengira `bash` di PowerShell adalah Git Bash

Di Windows yang memasang WSL, mengetik `bash` di PowerShell umumnya menjalankan `C:\Windows\System32\bash.exe`, yaitu **WSL**, bukan Git Bash. Periksa sendiri:

```powershell
(Get-Command bash).Source
bash -c 'uname -s'
& 'C:\Program Files\Git\bin\bash.exe' -c 'uname -s'
```

Di mesin seperti itu, baris kedua mencetak `Linux`, sedangkan baris ketiga mencetak teks yang diawali `MINGW64_NT`. Akibatnya skrip bisa melihat tool, `PATH`, dan lokasi file yang berbeda dari perkiraan Anda. Panggil shell yang Anda maksud secara eksplisit, atau pilih profile-nya di terminal.

> [!WARNING]
> **Jebakan:** file `.sh` dengan line ending Windows (CRLF) bisa gagal di Linux dengan pesan aneh seperti `set: pipefail: invalid option name`, karena karakter `\r` dianggap bagian dari teks. Git Bash bisa memaafkannya, sehingga masalahnya baru muncul di WSL, container, atau CI. Repository ini memaksa LF untuk `*.sh` lewat `.gitattributes`; detailnya di F03.

### 3. Lupa bahwa skrip PowerShell berbagi process dengan terminal

```powershell
# Pseudo-code, tidak untuk dijalankan
# Isi skrip.ps1:
$env:PATH = 'C:\tool-sementara'
# Setelah .\skrip.ps1 selesai, PATH di terminal Anda ikut berubah
```

Menjalankan `.\skrip.ps1` tidak membuat process baru. Perubahan `$env:` di dalamnya **tetap berlaku** di terminal Anda setelah skrip selesai. Pada contoh di atas, perintah seperti `git` mendadak "tidak dikenali" sampai terminal dibuka ulang. Perbaikannya: tambahkan entri di depan nilai lama (bukan menggantinya), simpan nilai lama, dan kembalikan di `finally`, seperti di `urutan-path.ps1`.

bash berperilaku sebaliknya: `./skrip.sh` berjalan di process anak, sehingga `export` di dalamnya **tidak** sampai ke terminal Anda. Kalau memang ingin mengubah terminal saat ini, muat dengan `source ./skrip.sh`. Padanan di PowerShell untuk memuat function dari file adalah dot-sourcing, yaitu `. .\skrip.ps1`.

### 4. Memakai terminal lama setelah memasang tool

Anda memasang sebuah tool, lalu terminal yang sama menjawab "tidak dikenali". Installer mengubah `PATH` yang tersimpan, tetapi process yang sudah berjalan masih memegang salinan lama. Tutup lalu buka terminal baru. Terminal di VS Code mewarisi environment dari VS Code, jadi tutup juga VS Code sepenuhnya.

### 5. Git Bash mengubah argumen yang mirip path

```bash
node -p "process.argv[1]" /api/booking
```

```text
C:/Program Files/Git/api/booking
```

Git Bash mengira `/api/booking` adalah path Unix dan mengubahnya menjadi path Windows sebelum menyerahkannya ke program Windows. Ini bisa merusak argumen berisi rute URL atau path di dalam container. Matikan konversi untuk satu perintah:

```bash
MSYS_NO_PATHCONV=1 node -p "process.argv[1]" /api/booking
```

```text
/api/booking
```

Bagian `C:/Program Files/Git` mengikuti tempat Git terpasang. Variabel `MSYS_NO_PATHCONV` khusus Git for Windows.

## Di dunia nyata

Banyak tim backend menaruh folder `scripts/` di repository untuk menyiapkan database lokal, menjalankan test, atau membuat data contoh fiktif. Karena anggota tim bisa memakai Windows, macOS, atau Linux, skrip bersama biasanya ditulis dalam bash, disediakan dalam dua versi, atau digantikan perintah milik build tool yang lintas platform.

Pipeline CI sering berjalan di Linux. Karena itu perbedaan huruf besar/kecil pada nama file dan line ending bisa baru ketahuan di sana. Container yang akan Anda pelajari di F08 umumnya juga berbasis Linux, dan konfigurasinya dimasukkan lewat environment variable, persis konsep yang Anda pakai di sini.

Di sistem internal korporasi, laptop developer sering dikelola tim IT: hak Administrator dibatasi dan execution policy diatur lewat Group Policy. Pemahaman tentang scope user dan scope process membantu Anda bekerja di dalam batasan itu, tanpa mengakali aturan.

Saat on-call (giliran jaga menangani gangguan), keterampilan pipe dipakai untuk pertanyaan cepat seperti "endpoint mana yang paling banyak error sejam terakhir". Sistem yang matang punya tool observability (pemantauan kondisi sistem dari log dan metrik) untuk itu, tetapi terminal tetap berguna saat tool tersebut belum ada.

## Latihan

Kerjakan di folder Anda sendiri sebelum membuka solusi. Setiap solusi punya skrip `uji.ps1` dan `uji.sh`. Minimal selesaikan versi PowerShell; versi bash adalah tambahan yang disarankan.

1. **[Dasar]** Tulis skrip `buat-struktur` yang membuat folder `layanan-gudang` berisi folder `src`, `tests`, `docs`, file `README.md`, `.env.example` (isi `APP_PORT=8080`), dan `docs/keputusan.md`.
   - *Kriteria selesai:* semua item ada, dan menjalankan skrip dua kali tidak menghasilkan error. Petunjuk: `New-Item -Force` untuk folder (bash: `mkdir -p`) tidak error bila folder sudah ada, dan `Set-Content` menimpa file. Bandingkan dengan [solusi/latihan-1](solusi/latihan-1/README.md).
2. **[Dasar]** Dari `kode/data/akses.csv`, tampilkan tiga path dengan rata-rata `durasi_ms` tertinggi, satu baris per path dengan format `<rata-rata> <path>`.
   - *Kriteria selesai:* keluarannya berurutan `1900 /api/laporan`, `304 /api/booking`, `50 /api/pelanggan`. Petunjuk: setelah `Group-Object path`, anggota tiap kelompok ada di property `Group`; hitung rata-ratanya dengan `Measure-Object durasi_ms -Average`, bulatkan dengan `[int]`, dan ambil tiga teratas dengan `Select-Object -First 3`. Di bash, `awk` bisa menjumlahkan per path, lalu `sort` dan `head -n 3`. Lihat [solusi/latihan-2](solusi/latihan-2/README.md).
3. **[Menengah]** Tulis `cek-konfigurasi` yang membaca `APP_ENV` (default `Development`) dan `APP_PORT` (default `8080`). Port yang valid adalah bilangan 1 sampai 65535.
   - *Kriteria selesai:* nilai valid mencetak `APP_ENV=... APP_PORT=...` dengan exit code 0; `0`, `65536`, dan `abc` menulis pesan error dengan exit code 1. Petunjuk: `[int]::TryParse($teks, [ref]$angka)` menghasilkan `$false` bila teks bukan bilangan bulat (siapkan `$angka = 0` lebih dulu). Pesan error lazim ditulis ke stderr, saluran keluaran khusus error: `[Console]::Error.WriteLine('pesan')` di PowerShell, `echo 'pesan' >&2` di bash. Lihat [solusi/latihan-3](solusi/latihan-3/README.md).
4. **[Menengah]** Buat `cari-perintah <nama>`: telusuri setiap folder `PATH` dan cetak semua file yang cocok sesuai urutan, tanpa memakai `Get-Command`, `where.exe`, `which`, atau `type`.
   - *Kriteria selesai:* baris pertama menunjuk file yang sama dengan hasil pertama `Get-Command git -All` (atau `type -a git`), dan exit code 1 bila tidak ditemukan. Petunjuk: pakai dua `foreach` bersarang, atas folder di `PATH` dan atas ekstensi di `$env:PATHEXT`, lalu periksa tiap calon dengan `Test-Path -PathType Leaf` (hanya cocok untuk file). Di bash, cukup periksa dengan `[[ -f ... && -x ... ]]` (ada dan boleh dijalankan). Lihat [solusi/latihan-4](solusi/latihan-4/README.md).
5. **[Tantangan]** Buat version manager mini: function `Use-Versi` (bash: `pakai_versi`) yang menerima folder akar dan nama versi, lalu menaruh folder versi itu di depan `PATH` terminal saat ini.
   - *Kriteria selesai:* setelah berpindah dari `v1` ke `v2`, hanya ada satu entri dari folder akar di `PATH`; versi yang tidak ada ditolak tanpa mengubah `PATH`; terminal baru tidak terpengaruh. Petunjuk: muat file function dengan dot-sourcing atau `source` (Kesalahan umum nomor 3). Pecah `PATH` dengan `-split`, buang entri yang diawali folder akar (method `StartsWith`), lalu gabungkan lagi dengan `-join`. `throw 'pesan'` menghentikan function dengan error (bash: `return 1`). Lihat [solusi/latihan-5](solusi/latihan-5/README.md).

## Ringkasan

- Terminal adalah jendelanya, shell yang menafsirkan perintahnya. Di Windows Anda memakai PowerShell, dan bash untuk dunia Linux.
- Pipe meneruskan keluaran ke perintah berikutnya: teks di bash, object antar-cmdlet di PowerShell.
- Path relatif dihitung dari working directory, bukan dari lokasi skrip.
- Environment variable diwariskan dari induk ke anak, tidak pernah sebaliknya. `$env:` hanya mengubah process saat ini.
- Perintah ditemukan lewat `PATH`, dan folder yang lebih dulu menang. Periksa dengan `Get-Command <nama> -All` atau `type -a <nama>`.
- Package manager memasang tool; version manager memilih versi yang aktif.
- Pakai WSL2 saat Anda butuh perilaku Linux sungguhan. Git Bash bukan Linux.
- Exit code `0` berarti berhasil; skrip otomasi harus berhenti saat ada kegagalan.

## Referensi resmi

- [PowerShell: about_Environment_Variables](https://learn.microsoft.com/powershell/module/microsoft.powershell.core/about/about_environment_variables)
- [PowerShell: about_Pipelines](https://learn.microsoft.com/powershell/module/microsoft.powershell.core/about/about_pipelines)
- [PowerShell: about_Command_Precedence](https://learn.microsoft.com/powershell/module/microsoft.powershell.core/about/about_command_precedence)
- [PowerShell: about_Execution_Policies](https://learn.microsoft.com/powershell/module/microsoft.powershell.core/about/about_execution_policies)
- [GNU Bash Reference Manual](https://www.gnu.org/software/bash/manual/bash.html)
- [MSYS2: Filesystem Paths](https://www.msys2.org/docs/filesystem-paths/)
- [Git for Windows: release notes](https://github.com/git-for-windows/build-extra/blob/main/ReleaseNotes.md), bagian Known issues (`MSYS_NO_PATHCONV`)
- [Windows Package Manager (winget)](https://learn.microsoft.com/windows/package-manager/winget/)
- [WSL: instalasi](https://learn.microsoft.com/windows/wsl/install), [perbandingan WSL 1 dan WSL 2](https://learn.microsoft.com/windows/wsl/compare-versions), dan [bekerja lintas filesystem](https://learn.microsoft.com/windows/wsl/filesystems)
- [nvm-windows](https://github.com/nvm-windows/nvm), perintah [`nvm use`](https://docs.nvm-windows.com/command/nvm/use/) dan [`nvm pin`](https://docs.nvm-windows.com/command/nvm/pin), serta [nvm (nvm-sh)](https://github.com/nvm-sh/nvm)
- [SDKMAN!: instalasi](https://sdkman.io/install) dan [pemakaian](https://sdkman.io/usage)
- [.NET: global.json](https://learn.microsoft.com/dotnet/core/tools/global-json)
- [VS Code: Extension Marketplace](https://code.visualstudio.com/docs/configure/extensions/extension-marketplace) dan [VS Code di WSL](https://code.visualstudio.com/docs/remote/wsl)

---

← [F01 · Cara kerja komputer & program](../F01-cara-kerja-komputer-dan-program/README.md) · [Fondasi](../README.md) · [Silabus](../../SILABUS.md) · [F03 · Git & GitHub](../F03-git-dan-github/README.md) →
