# F03 · Git & GitHub

> **Bagian:** 00 · Fondasi bersama · **Level:** Pemula · **Estimasi:** ±4 jam
>
> **Prasyarat:** [F02 · Terminal & lingkungan kerja](../F02-terminal-dan-lingkungan-kerja/README.md), Git 2.40 atau lebih baru (lihat [SETUP.md](../../SETUP.md))

Git mencatat riwayat perubahan kode, dan GitHub menjadi tempat tim berbagi serta meninjau perubahan itu. Hampir semua pekerjaan Anda di tiga track akan lewat dua alat ini, jadi modul ini membangun model mentalnya lebih dulu, lalu melatihnya di repository sementara yang aman untuk dirusak.

## Tujuan pembelajaran

Setelah menyelesaikan modul ini, Anda dapat:

1. Menjelaskan peran working tree, staging area, dan commit, lalu menyusun commit yang berisi satu urusan.
2. Membuat branch, menggabungkannya dengan merge atau rebase, dan memilih di antara keduanya dengan alasan yang jelas.
3. Menyelesaikan conflict saat merge maupun rebase.
4. Menyinkronkan pekerjaan lewat remote dengan `fetch`, `pull`, dan `push`, serta menjelaskan alur pull request dan code review di GitHub.
5. Mengonfigurasi `.gitignore` dan `.gitattributes`, termasuk memperbaiki masalah line ending di Windows.
6. Menulis pesan commit dengan format Conventional Commits dan membandingkan trunk-based development dengan GitFlow.

## Konsep

### Masalah yang diselesaikan

Bayangkan Anda dan seorang rekan mengerjakan aplikasi kasir sebuah warung. Tanpa alat bantu, Anda berdua bertukar folder lewat chat: `kasir-final`, `kasir-final-revisi`, `kasir-final-revisi-BENAR`. Dalam seminggu muncul pertanyaan yang tidak bisa dijawab:

- Versi mana yang sedang dipakai di warung?
- Siapa yang mengubah harga kopi, kapan, dan kenapa?
- Bagaimana mengembalikan keadaan hari Senin tanpa membuang perbaikan hari Selasa?
- Kalau dua orang mengubah file yang sama, hasil siapa yang dipakai?

**Version control** adalah sistem yang mencatat setiap perubahan file beserta penulis, waktu, dan alasannya, sehingga pertanyaan di atas punya jawaban. **Git** adalah version control yang terdistribusi: setiap orang menyimpan salinan lengkap riwayat di komputernya. Anda bisa melihat riwayat, membuat commit, dan berpindah versi tanpa koneksi internet.

**Git** dan **GitHub** bukan hal yang sama. Git adalah program yang berjalan di komputer Anda. GitHub adalah layanan web yang menyimpan repository Git dan menambahkan fitur kolaborasi, misalnya pull request. Layanan sejenis ada juga, seperti GitLab dan Bitbucket.

### Repository dan commit

**Repository** (sering disingkat repo) adalah folder project beserta seluruh riwayatnya. Riwayat itu tersimpan di subfolder tersembunyi bernama `.git`. Menghapus `.git` berarti menghapus riwayat lokal.

**Commit** adalah snapshot isi project pada satu titik waktu, lengkap dengan pesan, penulis, tanggal, dan penunjuk ke commit sebelumnya (disebut **parent**). Setiap commit punya **hash**, yaitu sidik jari berupa deretan karakter heksadesimal seperti `bc4c30a`. Hash dihitung dari isi commit, termasuk parent-nya. Konsekuensinya penting: commit tidak bisa diubah. "Mengubah" commit sebenarnya membuat commit baru dengan hash baru.

Selisih isi file antara dua keadaan, misalnya antara dua commit, disebut **diff**. Diff menunjukkan baris mana yang dihapus dan baris mana yang ditambahkan.

### Tiga area: working tree, staging area, dan riwayat

Sering kali Anda mengubah beberapa hal sekaligus: memperbaiki harga yang salah dan menambah file jam buka. Dua hal itu sebaiknya menjadi dua commit, supaya masing-masing bisa ditinjau dan dibatalkan sendiri. Git menyediakan area perantara untuk memilih apa yang masuk ke commit berikutnya.

```mermaid
flowchart LR
    W["Working tree<br/>file yang Anda edit"] -->|git add| S["Staging area<br/>calon isi commit"]
    S -->|git commit| R["Riwayat<br/>kumpulan commit"]
    R -->|git switch / git restore| W
```

- **Working tree** adalah file di folder project seperti yang Anda lihat di editor.
- **Staging area** (disebut juga index) adalah daftar isi untuk commit berikutnya.
- **Riwayat** adalah commit yang sudah tersimpan.

File yang belum pernah masuk staging area atau commit berstatus **untracked**. File yang sudah dikenal Git berstatus **tracked**.

Satu hal yang sering membingungkan: `git add` mengambil isi file **pada saat itu**. Kalau Anda mengedit file lagi sesudahnya, perubahan terbaru belum ada di staging area dan perlu di-`add` lagi.

### Branch dan HEAD

Anda sedang membuat fitur diskon yang butuh tiga hari. Di tengah jalan, ada bug harga yang harus diperbaiki hari ini. Kalau semuanya ditumpuk di satu garis riwayat, perbaikan bug ikut membawa diskon yang belum selesai.

**Branch** adalah penunjuk bernama ke sebuah commit. Branch bukan salinan folder, sehingga membuatnya murah. Setiap commit baru menggeser penunjuk branch yang sedang aktif. Branch utama biasanya bernama `main`.

**HEAD** adalah penunjuk ke posisi Anda sekarang, biasanya ke sebuah branch. `git switch nama-branch` memindahkan HEAD sekaligus menyesuaikan isi working tree. Menuliskan isi sebuah commit ke working tree seperti ini disebut **checkout**.

```powershell
git switch -c feature/diskon   # -c: buat branch baru, lalu pindah ke sana
git switch main                # kembali ke main
```

### Merge: menggabungkan dua garis riwayat

**Merge** menggabungkan perubahan dari branch lain ke branch yang sedang aktif. Ada dua bentuk.

**Fast-forward** terjadi bila branch tujuan tidak punya commit baru sejak branch fitur dibuat. Git hanya memajukan penunjuknya, tanpa commit tambahan.

**Merge commit** dibuat bila kedua branch sama-sama maju. Commit ini punya dua parent dan menyatukan hasil keduanya. Pada diagram berikut, `M` adalah merge commit.

```mermaid
flowchart LR
    A((A)) --> B((B))
    B --> C((C main))
    B --> D((D))
    D --> E((E fitur))
    C --> M((M merge))
    E --> M
```

### Rebase: memindahkan pijakan commit

**Rebase** mengambil commit milik branch Anda, lalu memutarnya ulang satu per satu di atas ujung branch lain. Hasilnya riwayat lurus, seolah-olah Anda baru mulai bekerja setelah perubahan terbaru.

```mermaid
flowchart LR
    A((A)) --> B((B))
    B --> C((C main))
    C --> D1(("D'"))
    D1 --> E1(("E' fitur"))
```

`D'` dan `E'` berisi perubahan yang sama dengan `D` dan `E`, tetapi merupakan **commit baru** dengan hash baru, karena parent-nya berubah. Di sinilah letak perbedaan keduanya:

| | Merge | Rebase |
|---|---|---|
| Bentuk riwayat | Bercabang, ada merge commit | Lurus |
| Commit lama | Tetap apa adanya | Diganti commit baru |
| Kelebihan | Mencatat kapan penggabungan terjadi | Riwayat mudah dibaca |
| Risiko | Riwayat ramai bila terlalu sering | Mengacaukan rekan bila branch dipakai bersama |

Aturan praktis yang aman: **rebase boleh untuk commit yang hanya ada pada Anda.** Jangan me-rebase branch yang dipakai orang lain, karena mereka masih memegang commit lama dan riwayat Anda dan mereka jadi tidak cocok.

### Conflict

Git bisa menggabungkan perubahan secara otomatis bila keduanya menyentuh file berbeda, atau bagian berbeda yang cukup berjauhan di file yang sama. **Conflict** terjadi bila dua sisi mengubah bagian yang sama dengan hasil berbeda. Git tidak menebak. Ia menandai bagian itu di file dan menunggu Anda memutuskan. Contoh isi `menu.txt` yang ditandai:

```text
<<<<<<< HEAD
Kopi susu gula aren;18000
=======
Kopi susu;20000
>>>>>>> feature/harga-baru
```

Bagian di atas `=======` berasal dari posisi Anda sekarang (HEAD). Bagian di bawahnya berasal dari yang sedang digabungkan. Menyelesaikan conflict bukan berarti memilih salah satu. Sering kali jawaban yang benar adalah gabungan keduanya: pada contoh ini nama baru **dan** harga baru.

Conflict bukan tanda ada yang rusak. Ia terjadi karena dua orang mengambil keputusan di tempat yang sama, dan hanya manusia yang tahu niat keduanya.

### Remote: fetch, pull, dan push

**Remote** adalah repository lain yang terhubung dengan repository Anda, biasanya di server. Nama default-nya `origin`. Mengambil salinan pertama kali disebut **clone**.

```mermaid
flowchart LR
    S["Repository di server<br/>(origin)"] -->|git fetch| T["origin/main<br/>catatan posisi server"]
    T -->|git merge / git rebase| L["main lokal"]
    L -->|git push| S
```

- `git fetch` mengunduh commit baru dan memperbarui `origin/main`. Branch dan file Anda **tidak berubah**.
- `git pull` adalah `fetch` lalu langsung menggabungkan hasilnya (merge atau rebase, tergantung konfigurasi).
- `git push` mengirim commit Anda ke server.

Server menolak `push` bila ia punya commit yang belum Anda miliki. Penolakan ini melindungi pekerjaan rekan Anda agar tidak tertimpa. Perlindungan itu bisa dilangkahi dengan **force push** (`git push --force`), yang memaksa server mengganti riwayatnya dengan riwayat Anda. Karena itu force push berbahaya di branch bersama.

Bila branch lokal dan server sama-sama punya commit baru, Git versi sekarang bisa menolak `git pull` sampai Anda memilih caranya: `git pull --rebase` atau `git pull --no-rebase` (merge).

### GitHub, pull request, dan code review

**Pull request** (PR) adalah permintaan untuk menggabungkan sebuah branch ke branch lain. Fungsinya bukan sekadar tombol merge: di sana perubahan dibahas, diperiksa otomatis, dan diputuskan layak atau tidaknya. Alur dasarnya, yang oleh GitHub disebut GitHub flow:

1. Buat branch dari `main`.
2. Commit pekerjaan, lalu push branch itu.
3. Buka pull request. Bila belum selesai tetapi ingin masukan awal, buka sebagai draft, yaitu PR yang ditandai belum siap di-merge.
4. Tanggapi komentar dengan commit tambahan di branch yang sama. PR ikut terbarui.
5. Merge setelah disetujui, lalu hapus branch.

Pemeriksaan otomatis di PR biasanya dijalankan oleh **CI** (continuous integration): server yang menjalankan build dan test setiap kali ada perubahan. **Build** adalah proses mengubah kode sumber menjadi program yang bisa dijalankan, sedangkan **test** adalah kode yang memeriksa apakah program berperilaku benar. Hasil CI tampil di PR sebagai **status check**, lulus atau gagal.

**Code review** adalah pemeriksaan perubahan oleh orang lain sebelum digabungkan. Tujuannya menangkap bug, menjaga rancangan tetap konsisten, dan menyebarkan pengetahuan supaya tidak hanya satu orang yang paham sebuah bagian. Reviewer di GitHub memberi salah satu dari tiga keputusan: **Comment** (masukan saja), **Approve** (siap digabung), atau **Request changes** (perlu diperbaiki dulu).

Tombol merge di GitHub punya tiga cara, dan pengaturan repository menentukan mana yang tersedia:

| Cara | Hasil di `main` |
|---|---|
| Create a merge commit | Semua commit PR ditambah satu merge commit |
| Squash and merge | Semua commit PR dilebur menjadi satu commit |
| Rebase and merge | Commit PR disusun lurus tanpa merge commit, dengan hash baru |

### `.gitignore`: yang tidak boleh masuk repository

Tidak semua file di folder project pantas disimpan. Hasil build dan **dependency** (kode pihak lain yang dipakai project Anda) bisa dibuat ulang dan ukurannya besar. **Secret**, yaitu nilai rahasia seperti password atau token, tidak boleh tersebar. `.gitignore` berisi pola nama file yang diabaikan Git.

```text
# File: kode/templat/gitignore.txt
# File lokal yang berisi secret
.env
.env.*
!.env.example

# Hasil build dan dependency yang bisa dibuat ulang
bin/
obj/
target/
node_modules/
dist/

# Log dan file sementara
*.log
*.tmp
```

Pola `*` mencocokkan sembarang nama, garis miring di akhir (`bin/`) berarti folder, dan `!` di awal mengecualikan kembali (`.env.example` tetap masuk sebagai contoh tanpa nilai rahasia). Folder `bin/` dan `obj/` milik .NET, `target/` milik Maven, `node_modules/` dan `dist/` milik Node.js.

`.gitignore` **hanya berlaku untuk file untracked**. File yang sudah telanjur di-commit tetap dilacak walaupun polanya ditambahkan belakangan.

### Line ending dan `.gitattributes`

Di akhir setiap baris teks ada karakter tak terlihat. Windows secara tradisional memakai dua karakter, **CRLF** (carriage return + line feed). Linux dan macOS memakai satu, **LF**. Penanda akhir baris ini disebut **line ending**.

Masalahnya muncul saat tim memakai OS berbeda, atau saat file dari Windows dijalankan di server atau container Linux (container dibahas di F08):

- Diff menunjukkan seluruh file berubah, padahal hanya penanda baris yang beda.
- Script shell (`.sh`) ber-CRLF gagal dijalankan di Linux, karena karakter CR dianggap bagian dari perintah.

Git punya konfigurasi `core.autocrlf`, yang di instalasi Git for Windows sering aktif (`true`). Nilai `true` mengubah CRLF menjadi LF saat disimpan, dan sebaliknya saat di-checkout. Kelemahannya, konfigurasi ini milik komputer masing-masing, sehingga hasilnya bisa berbeda antar anggota tim.

`.gitattributes` lebih bisa diandalkan karena ikut di-commit dan mengalahkan `core.autocrlf` untuk file yang diaturnya.

```text
# File: kode/templat/gitattributes.txt
# Semua file teks disimpan dan di-checkout dengan LF
* text=auto eol=lf

# Script Windows tetap CRLF di working tree
*.ps1 text eol=crlf
*.cmd text eol=crlf
*.bat text eol=crlf

# Script untuk Linux harus LF
*.sh text eol=lf

# File binary tidak boleh diubah
*.png binary
*.jpg binary
*.pdf binary
```

`text=auto` meminta Git menebak apakah file berupa teks, lalu menyimpan file teks dengan LF. `eol` menentukan line ending di working tree. `binary` melarang konversi line ending dan diff teks.

### Conventional Commits

Pesan seperti `update`, `fix`, atau `asdf` tidak membantu siapa pun enam bulan kemudian. **Conventional Commits** adalah format pesan commit yang disepakati:

```text
<type>(<scope opsional>): <deskripsi singkat>

<body opsional: kenapa perubahan ini dibuat>

<footer opsional>
```

**Type** adalah jenis perubahan. **Scope** adalah bagian project yang disentuh, misalnya `menu`. Contoh pesan dengan body:

```text
fix(menu): perbarui harga kopi susu

Harga bahan dari pemasok naik sejak awal bulan.
```

| Type | Dipakai untuk |
|---|---|
| `feat` | Fitur baru |
| `fix` | Perbaikan bug |
| `docs` | Dokumentasi |
| `refactor` | Merapikan kode tanpa mengubah perilaku |
| `test` | Menambah atau memperbaiki test |
| `chore` | Pekerjaan pemeliharaan, misalnya memperbarui konfigurasi |

Spesifikasinya hanya mendefinisikan makna `feat` dan `fix`. Type lain diperbolehkan dan lazim dipakai. Perubahan yang merusak kompatibilitas ditandai `!` sebelum titik dua (`feat(api)!: ...`) atau footer `BREAKING CHANGE:`. Karena formatnya teratur, alat otomatis bisa menurunkan nomor versi darinya. Aturannya mengikuti semantic versioning, yaitu penomoran `MAJOR.MINOR.PATCH` (misalnya `2.4.1`): `fix` menaikkan PATCH, `feat` menaikkan MINOR, dan breaking change menaikkan MAJOR.

### Strategi branching: trunk-based development dan GitFlow

Tim perlu sepakat: branch apa saja yang ada, berapa lama hidupnya, dan dari mana rilis dibuat.

**Trunk-based development** memakai satu branch utama (trunk, di Git biasanya `main`). Branch fitur berumur pendek, umumnya hitungan jam sampai satu atau dua hari, dan perubahan digabungkan sesering mungkin. Fitur yang belum selesai disembunyikan di balik **feature flag**, yaitu sakelar konfigurasi yang menghidupkan atau mematikan fitur tanpa deploy ulang (memasang ulang aplikasi di server).

**GitFlow** memakai dua branch berumur panjang, `main` (dulu `master`) untuk rilis production dan `develop` untuk integrasi, ditambah branch `feature/*`, `release/*`, dan `hotfix/*`.

```mermaid
flowchart TB
    subgraph TBD["Trunk-based"]
        F1[branch pendek] --> M1[main] --> P1[rilis]
    end
    subgraph GF["GitFlow"]
        F2[feature] --> D[develop] --> RL[release] --> M2[main]
        RL --> D
        H[hotfix] --> M2
        H --> D
    end
```

| | Trunk-based | GitFlow |
|---|---|---|
| Umur branch fitur | Pendek | Bisa berminggu-minggu |
| Conflict | Kecil-kecil | Jarang tetapi besar |
| Syarat | Test otomatis yang bisa dipercaya, review cepat | Disiplin mengelola banyak branch |
| Cocok untuk | Web app dan API yang sering dirilis | Software berversi yang beberapa versinya dipelihara sekaligus |

Penulis model GitFlow sendiri menambahkan catatan pada 2020: untuk aplikasi web yang dirilis terus-menerus, alur yang lebih sederhana seperti GitHub flow lebih pas. Materi ini memakai gaya trunk-based dengan pull request. Anda tetap perlu mengenal GitFlow karena masih akan Anda temui.

## Praktik

Semua latihan berjalan di repository sementara di `$env:TEMP\belajar-git-f03`, dibuat oleh skrip di folder [kode](kode/README.md). Skrip hanya menulis `git config --local`, yaitu konfigurasi di dalam repository latihan itu. Config global Anda tidak disentuh, dan tidak ada yang dikirim ke internet.

### Langkah 0 · Menyiapkan

Buka PowerShell di folder repository materi, lalu masuk ke folder kode modul ini. Simpan path-nya di variabel `$kode` supaya skrip bisa dipanggil dari mana pun selama sesi terminal itu.

```powershell
git --version
cd 00-fondasi\F03-git-dan-github\kode
$kode = (Get-Location).Path
```

Bila PowerShell menolak menjalankan skrip karena execution policy (dijelaskan di [F02](../F02-terminal-dan-lingkungan-kerja/README.md)), izinkan **hanya untuk sesi terminal ini**:

```powershell
Set-ExecutionPolicy -Scope Process -ExecutionPolicy RemoteSigned
```

Bila materi ini Anda unduh sebagai ZIP, Windows bisa menandai skripnya sebagai file dari internet. Baca dulu isinya, lalu buka tandanya untuk semua skrip modul ini, termasuk yang ada di folder `solusi`:

```powershell
Get-ChildItem $kode\.. -Recurse -Filter *.ps1 | Unblock-File
```

Dua catatan sebelum mulai:

- Perintah seperti `git log` dan `git diff` menampilkan hasil panjang lewat pager, yaitu penampil teks per layar. Tekan `q` untuk keluar.
- Hash commit buatan skrip sama persis di komputer Anda karena tanggalnya dipatok. Hash commit yang **Anda** buat akan berbeda dari contoh.

### Langkah 1 · Staging dan commit

```powershell
& "$kode\buat-latihan.ps1" -Skenario dasar
cd $env:TEMP\belajar-git-f03\dasar\repo
git status
```

```text
On branch main
Changes not staged for commit:
  (use "git add <file>..." to update what will be committed)
  (use "git restore <file>..." to discard changes in working directory)
	modified:   menu.txt

Untracked files:
  (use "git add <file>..." to include in what will be committed)
	jam-buka.txt

no changes added to commit (use "git add" and/or "git commit -a")
```

Folder itu juga berisi file `.env`, tetapi tidak disebut karena diabaikan. Lihat perubahannya, masukkan **satu** file ke staging area, lalu cek lagi.

```powershell
git diff
git add menu.txt
git status --short
```

Keluaran `git status --short`:

```text
M  menu.txt
?? jam-buka.txt
```

Pada keluaran `git diff`, baris berawalan `-` adalah isi lama dan baris berawalan `+` adalah isi baru.

Pada format pendek, huruf di kolom pertama berarti sudah di staging area, dan `??` berarti untracked. Setelah `git add`, `git diff` tidak lagi menampilkan `menu.txt`. Untuk melihat isi calon commit, pakai `git diff --staged`.

```powershell
git commit -m "fix(menu): perbarui harga kopi susu"
git log --oneline
```

```text
[main 0e7a303] fix(menu): perbarui harga kopi susu
 1 file changed, 1 insertion(+), 1 deletion(-)
0e7a303 (HEAD -> main) fix(menu): perbarui harga kopi susu
bc4c30a feat(menu): tambah pisang goreng
f984426 chore: inisialisasi daftar menu
```

Teks di dalam kurung bukan bagian dari pesan commit. Itu daftar penunjuk yang sedang berada di commit tersebut: `HEAD -> main` berarti Anda berada di branch `main`, dan `main` menunjuk commit itu.

Periksa kenapa `.env` diabaikan:

```powershell
git check-ignore -v .env
```

```text
.gitignore:2:.env	.env
```

Artinya aturan di baris 2 file `.gitignore` yang berlaku. Kalau suatu saat Anda salah memasukkan file ke staging area, `git restore --staged <file>` mengeluarkannya tanpa menghapus perubahan.

### Langkah 2 · Branch, fast-forward, dan membatalkan commit

Buat branch untuk file jam buka, commit di sana, lalu gabungkan.

```powershell
git switch -c feature/jam-buka
git add jam-buka.txt
git commit -m "docs: tambah jam buka"
git switch main
git merge feature/jam-buka
git branch -d feature/jam-buka
```

Opsi `-d` menghapus penunjuk branch yang sudah tergabung. Commit-nya tetap ada di `main`.

Keluaran `git merge` (hash Anda berbeda):

```text
Updating 0e7a303..babb89c
Fast-forward
 jam-buka.txt | 1 +
 1 file changed, 1 insertion(+)
 create mode 100644 jam-buka.txt
```

Kata `Fast-forward` menandakan `main` hanya dimajukan. Sekarang batalkan commit itu dengan `revert`, yaitu membuat commit baru yang membalik perubahan. Opsi `--no-edit` memakai pesan bawaan.

```powershell
git revert --no-edit HEAD
git log --oneline -3
```

Keluaran `git log`:

```text
74c7fff (HEAD -> main) Revert "docs: tambah jam buka"
babb89c docs: tambah jam buka
0e7a303 fix(menu): perbarui harga kopi susu
```

Riwayat tidak dihapus. Itulah sebabnya `revert` aman untuk commit yang sudah dibagikan.

### Langkah 3 · Merge dibandingkan rebase

Skenario `cabang` berisi `main` dan `feature/diskon` yang sama-sama sudah maju. Pindah dulu ke folder lain sebelum membuat skenario baru.

```powershell
cd $HOME
& "$kode\buat-latihan.ps1" -Skenario cabang
cd $env:TEMP\belajar-git-f03\cabang\repo
git log --oneline --graph --all
```

```text
* 5686838 (HEAD -> main) docs: tambah info hari buka
| * 86d084a (feature/diskon) feat(diskon): tambah diskon lansia
| * 135ffc5 feat(diskon): tambah diskon pelajar
|/  
* bc4c30a feat(menu): tambah pisang goreng
* f984426 chore: inisialisasi daftar menu
```

Opsi `--all` menampilkan semua branch, dan `--graph` menggambar percabangannya. Baca dari bawah (terlama) ke atas: setiap `*` adalah satu commit, sedangkan garis `|`, `/`, dan `\` menunjukkan hubungan parent.

**Cara pertama, merge:**

```powershell
git merge --no-edit feature/diskon
git log --oneline --graph --all
```

Keluaran `git log`:

```text
*   fbf6da7 (HEAD -> main) Merge branch 'feature/diskon'
|\  
| * 86d084a (feature/diskon) feat(diskon): tambah diskon lansia
| * 135ffc5 feat(diskon): tambah diskon pelajar
* | 5686838 docs: tambah info hari buka
|/  
* bc4c30a feat(menu): tambah pisang goreng
* f984426 chore: inisialisasi daftar menu
```

**Cara kedua, rebase.** Buat ulang skenarionya, lalu pindahkan branch fitur ke atas `main`.

```powershell
cd $HOME
& "$kode\buat-latihan.ps1" -Skenario cabang
cd $env:TEMP\belajar-git-f03\cabang\repo
git switch feature/diskon
git rebase main
git log --oneline --graph --all
```

Keluaran `git log`:

```text
* 20c94af (HEAD -> feature/diskon) feat(diskon): tambah diskon lansia
* 1d4ab3f feat(diskon): tambah diskon pelajar
* 5686838 (main) docs: tambah info hari buka
* bc4c30a feat(menu): tambah pisang goreng
* f984426 chore: inisialisasi daftar menu
```

Riwayatnya lurus, dan hash dua commit diskon berubah (`135ffc5` dan `86d084a` sudah diganti). Karena `main` tidak punya commit di luar branch ini, penggabungannya menjadi fast-forward:

```powershell
git switch main
git merge feature/diskon
```

**Menyelamatkan commit yang "hilang".** Git menyimpan catatan setiap perpindahan HEAD, disebut **reflog**. Coba buang dua commit terakhir, lalu kembalikan. `git reset --hard <commit>` memindahkan branch aktif ke commit itu dan menimpa working tree. `HEAD~2` berarti dua commit sebelum HEAD, sedangkan `HEAD@{1}` berarti posisi HEAD satu perpindahan yang lalu menurut reflog.

```powershell
git reset --hard HEAD~2
git reflog -4
git reset --hard "HEAD@{1}"
```

```text
HEAD is now at 5686838 docs: tambah info hari buka
5686838 (HEAD -> main) HEAD@{0}: reset: moving to HEAD~2
20c94af (feature/diskon) HEAD@{1}: merge feature/diskon: Fast-forward
5686838 (HEAD -> main) HEAD@{2}: checkout: moving from feature/diskon to main
20c94af (feature/diskon) HEAD@{3}: rebase (finish): returning to refs/heads/feature/diskon
HEAD is now at 20c94af feat(diskon): tambah diskon lansia
```

Tanda kutip pada `"HEAD@{1}"` wajib di PowerShell, karena `@{ }` punya arti sendiri di sana.

> [!CAUTION]
> **Keamanan:** `git reset --hard` dan `git restore <file>` membuang perubahan di working tree yang belum di-commit. Reflog tidak bisa mengembalikannya, karena perubahan itu tidak pernah tercatat. Jalankan `git status` dulu.

### Langkah 4 · Menyelesaikan conflict

```powershell
cd $HOME
& "$kode\buat-latihan.ps1" -Skenario konflik
cd $env:TEMP\belajar-git-f03\konflik\repo
git merge feature/harga-baru
```

```text
Auto-merging menu.txt
CONFLICT (content): Merge conflict in menu.txt
Automatic merge failed; fix conflicts and then commit the result.
```

`git status` menampilkan `menu.txt` di bawah `Unmerged paths` sebagai `both modified`. `Get-Content menu.txt` menampilkan penanda conflict seperti di bagian Konsep. Urutan penyelesaiannya selalu sama:

1. Buka file di editor (`code menu.txt` bila memakai VS Code).
2. Susun isi yang benar, lalu hapus ketiga baris penanda `<<<<<<<`, `=======`, dan `>>>>>>>`.
3. `git add menu.txt` untuk menandai sudah selesai.
4. `git commit` (saat merge) atau `git rebase --continue` (saat rebase).

Di repository latihan, butir 4 langsung memakai pesan bawaan. Di repository biasa, Git membuka editor untuk pesan itu. Kalau yang terbuka Vim, simpan dan keluar dengan menekan `Esc`, mengetik `:wq`, lalu `Enter`.

Kalau ragu di tengah jalan, `--abort` membatalkan operasinya dan Anda bisa mulai lagi. Untuk sekarang batalkan, karena Anda akan mengerjakannya di latihan 2.

```powershell
git merge --abort
git status --short --branch
```

```text
## main
```

Coba conflict yang sama lewat rebase:

```powershell
git switch feature/harga-baru
git rebase main
Get-Content menu.txt
git rebase --abort
```

Isi file saat rebase berhenti:

```text
<<<<<<< HEAD
Kopi susu gula aren;18000
=======
Kopi susu;20000
>>>>>>> aa32504 (feat(menu): naikkan harga kopi susu)
Teh manis;8000
Roti bakar;15000
Pisang goreng;12000
```

Walaupun Anda tadi berada di branch fitur, bagian `HEAD` berisi versi `main`. Penyebabnya: rebase berpijak di `main` lalu memutar ulang commit Anda di atasnya. Git menyebut sisi `HEAD` sebagai "ours" dan sisi yang sedang diterapkan sebagai "theirs", sehingga saat rebase keduanya terasa terbalik dibanding merge. Baca isinya, jangan menebak dari posisinya.

### Langkah 5 · Remote tanpa GitHub

Skenario `remote` membuat tiga folder: `server.git` (berperan sebagai GitHub), `andi`, dan `sari`. `server.git` adalah **bare repository**, yaitu repository tanpa working tree yang hanya menyimpan riwayat. Sari sudah push satu commit. Andi punya satu commit yang belum dikirim.

```powershell
cd $HOME
& "$kode\buat-latihan.ps1" -Skenario remote
cd $env:TEMP\belajar-git-f03\remote\andi
git remote -v
git status -sb
git push origin main
```

```text
origin	../server.git (fetch)
origin	../server.git (push)
## main...origin/main [ahead 1]
To ../server.git
 ! [rejected]        main -> main (fetch first)
error: failed to push some refs to '../server.git'
hint: Updates were rejected because the remote contains work that you do not
hint: have locally. This is usually caused by another repository pushing to
hint: the same ref. If you want to integrate the remote changes, use
hint: 'git pull' before pushing again.
hint: See the 'Note about fast-forwards' in 'git push --help' for details.
```

Perhatikan bahwa `git status` mengatakan Andi hanya `ahead 1`. Git di komputernya belum tahu soal commit Sari, karena belum fetch.

```powershell
git fetch origin
git status -sb
git log --oneline main..origin/main
```

```text
From ../server
   bc4c30a..b00b15b  main       -> origin/main
## main...origin/main [ahead 1, behind 1]
b00b15b (origin/main, origin/HEAD) docs: tambah jam buka
```

`main..origin/main` berarti "commit yang ada di `origin/main` tetapi tidak ada di `main`". Gabungkan lalu push. Di sini rebase cocok, karena commit Andi belum pernah dibagikan.

```powershell
git rebase origin/main
git push origin main
```

Baris terakhir keluaran push berbentuk `b00b15b..<hash baru>  main -> main`. Sekarang giliran Sari mengambil hasilnya, lalu membuat branch dan mengirimnya.

```powershell
cd ..\sari
git pull
git switch -c feature/menu-es
git push -u origin feature/menu-es
```

Keluaran perintah terakhir:

```text
branch 'feature/menu-es' set up to track 'origin/feature/menu-es'.
To ../server.git
 * [new branch]      feature/menu-es -> feature/menu-es
```

Opsi `-u` menetapkan **upstream**, yaitu pasangan branch di remote. Setelah itu `git push` dan `git pull` tanpa argumen sudah tahu tujuannya.

### Langkah 6 · Memeriksa line ending

Skenario `eol` meniru repository lama: tanpa `.gitattributes`, dengan file CRLF di dalam riwayat.

```powershell
cd $HOME
& "$kode\buat-latihan.ps1" -Skenario eol
cd $env:TEMP\belajar-git-f03\eol\repo
git ls-files --eol
```

```text
i/crlf  w/crlf  attr/                 	README.md
i/crlf  w/crlf  attr/                 	jalankan.sh
i/crlf  w/crlf  attr/                 	menu.txt
```

Kolom `i/` adalah line ending di dalam index (yang akan tersimpan), `w/` di working tree, dan `attr/` aturan yang berlaku. Anda akan memperbaikinya sendiri di latihan 4. Kuncinya perintah `git add --renormalize .`, yang menerapkan ulang aturan `.gitattributes` pada file yang sudah dilacak.

### Menghubungkan ke GitHub

Latihan modul ini tidak memerlukan akun GitHub. Repository latihan juga sudah dibuatkan oleh skrip. Untuk project Anda sendiri, buat repository-nya dengan `git init`. Jalankan di folder project, setelah menambahkan `.gitignore`:

```powershell
git init -b main
git status
git add .
git status
git commit -m "chore: commit pertama"
```

`git add .` memasukkan semua file yang tidak diabaikan, jadi baca keluaran `git status` kedua sebelum commit. Saat Anda siap menyimpannya di GitHub, langkahnya:

1. Buat repository **kosong** di situs GitHub (tanpa README, supaya riwayatnya tidak bertabrakan).
2. Di folder project Anda, daftarkan remote lalu push. Ganti `<username>` dan `<nama-repo>`.

```powershell
git remote add origin https://github.com/<username>/<nama-repo>.git
git push -u origin main
```

Sebaliknya, untuk mengambil repository yang sudah ada di server, pakai `git clone <url>`. Perintah itu membuat folder baru berisi riwayatnya, dengan remote `origin` yang sudah terdaftar.

Git for Windows menyertakan Git Credential Manager. Saat pertama kali butuh autentikasi lewat HTTPS, ia membuka browser untuk login, lalu menyimpan kredensial di Windows Credential Manager.

Identitas commit diatur dengan `user.name` dan `user.email` (lihat [SETUP.md](../../SETUP.md)). Alamat itu terlihat di riwayat repository. Kalau tidak ingin email pribadi tampil, GitHub menyediakan alamat `noreply` di pengaturan email akun Anda.

### Menjalankan dan menguji

Untuk memastikan semua skenario dan solusi berjalan di komputer Anda:

```powershell
cd $kode
.\uji.ps1
```

Baris terakhir yang diharapkan:

```text
UJI LULUS: semua skenario dan solusi berjalan sesuai harapan.
```

Keluaran di atasnya memuat banyak baris `[gagal]`, `CONFLICT`, dan `rejected`. Itu disengaja: test memastikan latihan yang belum dikerjakan memang dinilai belum lulus, dan solusi sengaja memicu conflict.

## Konvensi & best practice production

**Commit kecil dan utuh.** Satu commit berisi satu perubahan logis yang tidak merusak build. Commit seperti ini mudah ditinjau, mudah di-revert, dan memudahkan mencari commit penyebab bug.

**Pesan menjelaskan kenapa.** Diff sudah menunjukkan apa yang berubah. Tulis alasan dan konteksnya di body commit atau deskripsi PR.

**PR kecil.** PR berisi ratusan file cenderung disetujui tanpa benar-benar dibaca. Pecah pekerjaan besar menjadi beberapa PR yang masing-masing bisa dipahami sekali duduk.

**Deskripsi PR menjawab tiga hal:** masalah apa yang diselesaikan, bagaimana pendekatannya, dan bagaimana reviewer bisa memverifikasinya.

**Etika review.** Komentari kodenya, bukan orangnya. Bedakan yang wajib diperbaiki dari saran kecil. Banyak tim memberi awalan `Nit:` untuk hal remeh yang boleh diabaikan. Panduan review Google menyarankan menyetujui perubahan yang jelas memperbaiki kondisi codebase walaupun belum sempurna.

> [!IMPORTANT]
> **Di production:** lindungi branch `main` dengan branch protection atau ruleset di GitHub: wajib lewat pull request, minimal satu approval, dan status check (build serta test) harus lulus sebelum merge. Force push ke branch yang dilindungi diblokir secara default, biarkan begitu. Ketersediaan sebagian fitur bergantung pada jenis repository dan paket GitHub.

**Merapikan branch PR milik sendiri.** Setelah `git commit --amend` (mengganti commit terakhir dengan commit baru) atau rebase pada branch yang sudah di-push, `git push` biasa ditolak sebagai `non-fast-forward`. Gunakan `git push --force-with-lease`, yang hanya menimpa bila branch di server masih sama dengan yang terakhir Anda lihat. Bila ada rekan yang menambah commit di sana, push ditolak dan pekerjaannya selamat. Perlindungan ini melemah kalau ada alat yang menjalankan `fetch` diam-diam di latar belakang, jadi tetap pakai hanya pada branch yang Anda kerjakan sendiri.

## Kesalahan umum (anti-pattern)

### 1. Meng-commit file rahasia

```powershell
git add -f .env
git commit -m "update"
```

Opsi `-f` memaksa file yang diabaikan masuk. Hal serupa terjadi bila `.gitignore` dibuat setelah `git add .`. Akibatnya secret tersimpan di riwayat dan ikut ke setiap clone.

Pencegahannya: tulis `.gitignore` sebelum `git add` pertama, dan jangan memakai `-f` tanpa tahu isi filenya.

Bila sudah telanjur, `git rm --cached <file>` menghentikan pelacakan tanpa menghapus file di komputer Anda. Namun itu **tidak menghapus riwayat**. Cobalah di skenario `review`:

```powershell
cd $HOME
& "$kode\buat-latihan.ps1" -Skenario review
cd $env:TEMP\belajar-git-f03\review\repo
git switch feature/menu-baru
git rm --cached .env
git commit -m "chore: hentikan tracking file .env"
git show HEAD~1:.env
```

Perintah terakhir berarti "tampilkan isi `.env` pada commit sebelum HEAD". Isinya masih bisa dibaca:

```text
DB_PASSWORD=ganti-dengan-secret-anda
```

> [!CAUTION]
> **Keamanan:** secret yang pernah di-push harus dianggap bocor. Langkah pertama adalah **mencabut atau mengganti (rotate)** secret itu di sistem asalnya. Menulis ulang riwayat adalah urusan berikutnya, rumit, dan tidak menjangkau clone atau fork (salinan repository di akun GitHub lain) milik orang lain.

### 2. Menambahkan semua file tanpa melihat

```powershell
git add .
git commit -m "fix"
```

Akibatnya file percobaan dan perubahan yang tidak terkait ikut masuk, dengan pesan yang tidak menjelaskan apa pun. Perbaikannya: lihat dulu, pilih, baru commit.

```powershell
git status
git diff
git add menu.txt
git diff --staged
git commit -m "fix(menu): perbarui harga kopi susu"
```

### 3. Force push ke branch bersama

```powershell
git push --force origin main
```

Akibatnya commit rekan yang tidak ada di komputer Anda lenyap dari server. Perbaikannya: ambil dulu perubahan mereka, lalu push biasa.

```powershell
git fetch origin
git rebase origin/main
git push origin main
```

Untuk membatalkan commit yang sudah dibagikan, pakai `git revert`.

### 4. Menyelesaikan conflict dengan asal pilih

Saat merge berhenti karena conflict, ada jalan pintas yang mengambil versi Anda untuk seluruh file:

```powershell
git checkout --ours menu.txt
git add menu.txt
```

Akibatnya perubahan orang lain di file itu hilang tanpa peringatan. Tombol sejenis "terima semua versi saya" di editor sama bahayanya bila ditekan tanpa membaca. Build bisa tetap lulus, dan bug baru ketahuan berminggu-minggu kemudian.

Perbaikannya: baca kedua sisi, cari tahu niatnya (lihat `git log` atau tanya penulisnya), susun isi gabungan di editor, lalu jalankan test sebelum commit.

```powershell
code menu.txt          # susun isi yang benar
git diff               # periksa hasilnya
git add menu.txt
git commit
```

> [!WARNING]
> **Jebakan:** Git hanya mendeteksi conflict berdasarkan teks. Dua perubahan bisa tergabung mulus tetapi salah secara logika, misalnya satu orang mengganti nama function sementara orang lain menambah pemanggilan dengan nama lama di file lain. Karena itu CI tetap harus menjalankan build dan test setelah penggabungan.

### 5. Branch fitur yang hidup berminggu-minggu

Semakin lama sebuah branch terpisah, semakin banyak perubahan `main` yang tidak ia lihat, dan semakin besar conflict-nya. Perbaikannya: ambil perubahan `main` ke branch Anda secara rutin, dan pecah pekerjaan supaya bisa di-merge bertahap.

```powershell
git fetch origin
git merge origin/main   # atau git rebase origin/main bila branch hanya milik Anda
```

## Di dunia nyata

Di tim backend, alur harian umumnya begini: ambil tugas dari tracker (aplikasi pencatat tugas tim), buat branch seperti `feature/diskon-pelajar`, commit beberapa kali, push, buka PR, tunggu CI dan review, lalu merge. Rilis dibuat dari `main` atau dari **tag**, yaitu penunjuk bernama yang menandai satu commit secara tetap, misalnya `v1.2.0`.

Konvensinya berbeda antar organisasi. Ada tim produk web yang memakai trunk-based dengan squash merge supaya satu PR menjadi satu commit. Tim yang memelihara beberapa versi sekaligus, misalnya untuk software yang terpasang di server pelanggan, biasanya mempertahankan branch rilis. Di lingkungan teregulasi seperti perbankan, riwayat commit dan approval PR juga berguna sebagai jejak audit: siapa mengubah apa, dan siapa yang menyetujui. Menulis ulang riwayat `main` di lingkungan seperti itu lazimnya dilarang.

Saat masuk tim baru, jangan membawa kebiasaan lama begitu saja. Baca panduan kontribusinya, lihat `git log --oneline` untuk mengenali gaya pesannya, dan tanyakan strategi merge yang dipakai.

## Latihan

Buat skenarionya dengan `buat-latihan.ps1`, kerjakan dengan perintah `git`, lalu nilai dengan `periksa-latihan.ps1`. Contoh untuk latihan 1:

```powershell
cd $HOME
& "$kode\buat-latihan.ps1" -Skenario dasar
cd $env:TEMP\belajar-git-f03\dasar\repo
# ... kerjakan latihannya ...
& "$kode\periksa-latihan.ps1" -Latihan 1
```

Menjalankan `buat-latihan.ps1` lagi mengulang skenario dari awal. Skrip di folder `solusi/` juga membuat ulang skenarionya, jadi pekerjaan Anda di skenario itu akan tertimpa.

1. **[Dasar] Dua urusan, dua commit.** Skenario `dasar`. Simpan perubahan harga dan file jam buka sebagai dua commit terpisah dengan pesan Conventional Commits, tanpa memasukkan `.env`.
   - *Kriteria selesai:* `periksa-latihan.ps1 -Latihan 1` mencetak `LULUS`.
   - [Solusi](solusi/latihan-1/README.md)
2. **[Dasar] Conflict saat merge.** Skenario `konflik`. Di `main`, merge `feature/harga-baru`. Hasilnya harus memakai nama baru **dan** harga baru.
   - *Kriteria selesai:* `-Latihan 2` mencetak `LULUS`.
   - [Solusi](solusi/latihan-2/README.md)
3. **[Menengah] Conflict saat rebase.** Buat ulang skenario `konflik`. Rebase `feature/harga-baru` di atas `main` dan selesaikan conflict-nya.
   - *Kriteria selesai:* `-Latihan 3` mencetak `LULUS` (riwayat lurus, branch satu commit di depan `main`).
   - [Solusi](solusi/latihan-3/README.md)
4. **[Menengah] Seragamkan line ending.** Skenario `eol`. Tambahkan `.gitattributes`, normalisasi file yang sudah tersimpan, commit, lalu pastikan `jalankan.sh` di working tree benar-benar LF. Petunjuk: pakai `git add --renormalize .` untuk normalisasi. Setelah commit dan `git status` bersih, Git menulis ulang file bila Anda menghapusnya dengan `Remove-Item` lalu menjalankan `git restore .`.
   - *Kriteria selesai:* `-Latihan 4` mencetak `LULUS`.
   - [Solusi](solusi/latihan-4/README.md)
5. **[Menengah] Push yang ditolak.** Skenario `remote`, bekerja di folder `remote\andi`. Kirim commit Andi ke server tanpa menghilangkan commit Sari dan tanpa merge commit.
   - *Kriteria selesai:* `-Latihan 5` mencetak `LULUS`.
   - [Solusi](solusi/latihan-5/README.md)
6. **[Tantangan] Review sebuah perubahan.** Buat ulang skenario `review`. Baca isi `feature/menu-baru` dibanding `main` dengan `git log` dan `git diff main...feature/menu-baru`, lalu tulis komentar review seperti di PR (tiga titik berarti hanya perubahan yang dibuat branch itu sejak bercabang dari `main`): tandai mana yang wajib diperbaiki, mana saran, dan akhiri dengan keputusan.
   - *Kriteria selesai:* Anda menemukan minimal empat masalah, masing-masing dengan dampak dan usulan perbaikan, lalu membandingkannya dengan solusi.
   - [Solusi](solusi/latihan-6/README.md)

## Ringkasan

- Commit adalah snapshot yang tidak bisa diubah. Staging area menentukan isi commit berikutnya.
- Branch hanyalah penunjuk ke commit. Membuatnya murah, jadi pakai satu branch per tugas.
- Merge mempertahankan riwayat apa adanya. Rebase meluruskannya dengan membuat commit baru, sehingga hanya aman untuk commit yang belum dibagikan.
- Conflict diselesaikan dengan memahami niat kedua sisi, lalu `git add` dan lanjutkan operasinya. `--abort` tersedia sebagai jalan mundur.
- `fetch` hanya mengambil, `pull` mengambil lalu menggabungkan, `push` mengirim. Push ditolak berarti ada pekerjaan di server yang belum Anda punya.
- `.gitignore` tidak berlaku untuk file yang sudah dilacak, dan menghapus file tidak menghapusnya dari riwayat. Secret yang bocor harus diganti.
- `.gitattributes` menyeragamkan line ending untuk seluruh tim.
- Pesan commit yang jelas, PR kecil, review yang sopan, dan branch berumur pendek membuat kerja tim lancar.

## Referensi resmi

- [Pro Git: Recording Changes to the Repository](https://git-scm.com/book/en/v2/Git-Basics-Recording-Changes-to-the-Repository)
- [Dokumentasi `git rebase`](https://git-scm.com/docs/git-rebase)
- [Dokumentasi `git init`](https://git-scm.com/docs/git-init)
- [Dokumentasi `git clone`](https://git-scm.com/docs/git-clone)
- [Dokumentasi `git push` (`--force-with-lease`)](https://git-scm.com/docs/git-push)
- [Dokumentasi `gitignore`](https://git-scm.com/docs/gitignore)
- [Dokumentasi `gitattributes`](https://git-scm.com/docs/gitattributes)
- [GitHub Docs: GitHub flow](https://docs.github.com/en/get-started/using-github/github-flow)
- [GitHub Docs: Pull request reviews](https://docs.github.com/en/pull-requests/reference/pull-request-reviews)
- [GitHub Docs: Pull request merges](https://docs.github.com/en/pull-requests/reference/pull-request-merges)
- [GitHub Docs: About protected branches](https://docs.github.com/en/repositories/configuring-branches-and-merges-in-your-repository/managing-protected-branches/about-protected-branches)
- [GitHub Docs: Removing sensitive data from a repository](https://docs.github.com/en/authentication/keeping-your-account-and-data-secure/removing-sensitive-data-from-a-repository)
- [GitHub Docs: Caching your GitHub credentials in Git](https://docs.github.com/en/get-started/git-basics/caching-your-github-credentials-in-git)
- [GitHub Docs: Setting your commit email address](https://docs.github.com/en/account-and-profile/how-tos/email-preferences/setting-your-commit-email-address)
- [Microsoft Learn: about_Execution_Policies](https://learn.microsoft.com/en-us/powershell/module/microsoft.powershell.core/about/about_execution_policies)
- [Conventional Commits 1.0.0](https://www.conventionalcommits.org/en/v1.0.0/)
- [Trunk Based Development](https://trunkbaseddevelopment.com/)
- [Trunk Based Development: Short-Lived Feature Branches](https://trunkbaseddevelopment.com/short-lived-feature-branches/)
- [Vincent Driessen: A successful Git branching model (GitFlow, dengan catatan 2020)](https://nvie.com/posts/a-successful-git-branching-model/)
- [Google Engineering Practices: The standard of code review](https://google.github.io/eng-practices/review/reviewer/standard.html)

---

← [F02 · Terminal & lingkungan kerja](../F02-terminal-dan-lingkungan-kerja/README.md) · [Fondasi](../README.md) · [Silabus](../../SILABUS.md) · [F04 · Cara kerja internet & web](../F04-cara-kerja-internet-dan-web/README.md) →
