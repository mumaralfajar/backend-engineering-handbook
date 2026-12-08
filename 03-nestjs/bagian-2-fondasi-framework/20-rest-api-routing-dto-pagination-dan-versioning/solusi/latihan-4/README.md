# Solusi Latihan 4 · Multi-strategy Versioning (Header dan Media Type)

## Kenapa desain ini dipilih?

Pada `latihan-4`, satu class `VersionedPricingController` melayani kontrak v1 (field `priceIdr` datar) dan v2 (objek `pricing`) melalui dekorator `@Version('1')` dan `@Version('2')`, disertai endpoint kesehatan `@Version(VERSION_NEUTRAL)`. Memisahkan kontrak pada level handler menjaga logika domain tetap tunggal sementara strategi resolusi versi (`VersioningType.HEADER` atau `VersioningType.MEDIA_TYPE`) dapat diganti terpusat di bootstrap aplikasi tanpa menulis ulang controller.
