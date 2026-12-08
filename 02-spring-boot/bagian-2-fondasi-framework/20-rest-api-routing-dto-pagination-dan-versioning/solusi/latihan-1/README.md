# Penjelasan Solusi Latihan 1 — `@RestController`, `ResponseEntity`, dan Parameter Binding

## Kenapa pendekatan ini dipilih

Memakai `ResponseEntity<T>` alih-alih melempar POJO polos langsung memampukan controller memilih status kode HTTP tepat secara terarah (`201 Created` dengan header `Location` pada operasi buat baru dan `404 Not Found` saat data absen) sambil memisahkan variabel jalur (`@PathVariable`), query pencarian (`@RequestParam`), dan body JSON (`@RequestBody`).
