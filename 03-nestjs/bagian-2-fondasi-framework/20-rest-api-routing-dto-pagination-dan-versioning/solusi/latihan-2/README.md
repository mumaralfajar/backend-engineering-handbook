# Solusi Latihan 2 · Explicit DTO Shaping dan Serialisasi bigint Rupiah

## Kenapa desain ini dipilih?

Pada `latihan-2`, fungsi mapper murni `toPublicServiceDto` dan `toInvoiceLineDto` dipilih untuk menyusun ulang bentuk respons alih-alih mengembalikan objek domain langsung dengan operator spread. Pendekatan eksplisit ini mencegah kebocoran kolom sensitif (`internalCostIdr`, `staffPinHash`) sekaligus menghindari error runtime `TypeError: Do not know how to serialize a BigInt` ketika Express memanggil `JSON.stringify`.

Konversi `priceIdr.toString()` mempertahankan ketelitian angka rupiah utuh berapapun besarnya, sementara konversi naif `Number(priceIdr)` akan kehilangan presisi di atas `Number.MAX_SAFE_INTEGER`.
