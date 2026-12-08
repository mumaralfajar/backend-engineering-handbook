# Penjelasan Solusi Latihan 2 — DTO Mapping Manual & Konfigurasi `System.Text.Json`

## Kenapa pendekatan ini dipilih

Memetakan entity ke record DTO secara eksplisit lewat static method mencegah kebocoran kolom internal seperti `HppCostIdr` maupun `InternalNotes` ke respons API publik. Konfigurasi `JsonStringEnumConverter` dan `JsonIgnoreCondition.WhenWritingNull` memastikan enum terbaca manusiawi dan properti opsional bernilai `null` tidak menggemukkan payload JSON.
