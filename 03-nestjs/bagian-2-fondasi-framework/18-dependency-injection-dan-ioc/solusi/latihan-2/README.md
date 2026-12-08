# Penjelasan Solusi Latihan 2 — `useFactory` & Alias `useExisting`

## Kenapa pendekatan ini dipilih

`useFactory` bersama array `inject` cocok ketika sebuah objek konfigurasi (`PricingEngine`) perlu dirakit secara dinamis dari token lain sambil menjaga komputasi uang memakai tipe `bigint` rupiah utuh (`*Idr`). Sementara itu, `useExisting` menciptakan alias ke provider yang sudah ter-register sehingga kedua token menunjuk instans singleton yang persis sama (`===`), berbeda dengan `useClass` yang akan membuat instans ganda terpisah bila dipakai dua kali.
