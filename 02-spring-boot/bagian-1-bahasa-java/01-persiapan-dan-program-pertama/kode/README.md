# Kode · Modul 01 · Persiapan & program pertama

Contoh program Java 25 untuk [materi modul ini](../README.md). Domain contoh mengikuti konteks rekening dan tabungan (`com.example.belajar.persiapan`).

## Prasyarat

| Kebutuhan | Versi | Cek dengan |
|---|---|---|
| JDK (Eclipse Temurin) | 25 LTS | `java --version` dan `javac --version` |
| `JAVA_HOME` | Menunjuk ke JDK 25 | `$env:JAVA_HOME` |

Tidak ada dependency eksternal atau service Docker yang dibutuhkan di modul ini. Bila `java --version` belum menunjuk ke 25 karena bentrok PATH, periksa [SETUP.md bagian 5](../../../../SETUP.md#5-track-spring-boot-jdk-25-dan-maven).

## Menjalankan

### 1. Compact source file (Java 25 / JEP 512)

```powershell
java .\compact\HaloNasabah.java
```

### 2. Multi-file source execution (JEP 458)

```powershell
java .\multi-file\src\SimulasiSetoran.java 250000
```

### 3. Kompilasi eksplisit dengan `javac` dan inspeksi bytecode `javap`

```powershell
mkdir out
javac -d .\out .\klasik\src\com\example\belajar\persiapan\RingkasanRekening.java
java -cp .\out com.example.belajar.persiapan.RingkasanRekening 1009-8888-01
javap -c -cp .\out com.example.belajar.persiapan.RingkasanRekening
```

### 4. Skrip JShell interaktif

```powershell
jshell .\jshell-demo.jsh
```

## Menguji

Skrip `uji.ps1` mengompilasi ke direktori sementara di `%TEMP%` dan menguji keempat contoh di `kode/` serta keempat project di `solusi/`:

```powershell
pwsh -NoProfile -File .\uji.ps1
```

Hasil yang diharapkan:

```text
LULUS  kode/compact/HaloNasabah.java (JEP 512 + IO.println)
LULUS  kode/klasik (javac + java + javap -c)
LULUS  kode/multi-file/SimulasiSetoran.java (JEP 458)
LULUS  kode/jshell-demo.jsh
LULUS  solusi/latihan-1 (KartuNasabah.java compact)
LULUS  solusi/latihan-2 (KalkulatorBungaHarian)
LULUS  solusi/latihan-3 (RekapMutasi multi-file)
LULUS  solusi/latihan-4 (ValidasiPembukaanRekening)
SEMUA LULUS (8/8 pemeriksaan Modul 01 Java).
```

## Struktur

```text
kode/
├── README.md
├── uji.ps1
├── jshell-demo.jsh
├── compact/
│   └── HaloNasabah.java
├── klasik/src/com/example/belajar/persiapan/
│   └── RingkasanRekening.java
└── multi-file/src/
    ├── FormatRupiah.java
    └── SimulasiSetoran.java
```

## Versi dependency

Memakai JDK 25 standar (`java.base`, `java.math.BigDecimal`, `java.time`) tanpa dependency pihak ketiga.
