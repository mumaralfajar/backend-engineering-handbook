# Penjelasan Solusi Latihan 4 — Circular Dependency: `forwardRef` vs Refaktor `CustomerPreferenceStore`

## Kenapa pendekatan ini dipilih

`forwardRef(() => ...)` membantu memecahkan ketergantungan melingkar saat kode legacy belum sempat diurai, namun tetap menunda masalah arsitektur karena kedua service saling terikat erat. Desain yang sehat memindahkan state atau aturan bersama ke store/mediator ketiga (`CustomerPreferenceStore`) sehingga graf ketergantungan kembali searah (acyclic) dan lebih aman diuji.
