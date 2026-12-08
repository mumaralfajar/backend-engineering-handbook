# Solusi · Latihan 4 · Single-flight melawan cache stampede

Jawaban Latihan 4 di [materi modul](../../README.md).

## Prasyarat

Node.js 26.x. Tidak perlu Docker.

## Menjalankan

Solusi ini berupa service dan test, tanpa program demo; menjalankannya berarti menjalankan test.

## Menguji

Dari folder ini:

```powershell
node --test
```

Hasil yang diharapkan:

```text
ℹ tests 2
ℹ pass 2
ℹ fail 0
```

## Kenapa solusinya begini

- **Yang disimpan adalah Promise, bukan hasil.** Pemanggil kedua datang saat hasil belum ada, jadi yang bisa dibagikan adalah janji hasilnya.
- **Pengecekan dan `set` pada `#inFlight` terjadi tanpa `await` di antaranya**, sehingga di event loop Node.js tidak ada request lain yang menyelip.
- **`finally` menghapus entri** saat sukses maupun gagal. Tanpa itu, Promise yang gagal akan diberikan ke semua pemanggil berikutnya.
- **Hasil disalin** dengan `structuredClone` agar pemanggil tidak berbagi object yang sama.
- **Hanya berlaku per proses.** Dengan 10 instance, database masih bisa menerima 10 pembacaan serentak. Menekannya menjadi satu butuh koordinasi lewat penyimpanan bersama, yang membawa kerumitan sendiri.

## Versi dependency

Tidak ada package pihak ketiga.
