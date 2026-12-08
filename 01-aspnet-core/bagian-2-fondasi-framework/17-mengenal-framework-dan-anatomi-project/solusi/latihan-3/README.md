# Solusi Latihan 3 · Hardening Kestrel dan ForwardedHeaders

## Kenapa solusi ini didesain demikian

1. `options.AddServerHeader = false` mencegah Kestrel membocorkan banner versi server HTTP pada header `Server` ke client eksternal.
2. `options.Limits.MaxRequestBodySize = 64 * 1024` membatasi ukuran payload request agar request raksasa tidak menghabiskan memory atau memicu DoS ringan.
3. `ForwardedHeadersOptions` diaktifkan terbatas untuk `XForwardedFor` dan `XForwardedProto` dengan kepercayaan default khusus proxy loopback agar IP asli client tidak mudah dipalsukan.

## Cara menguji

```powershell
dotnet test .\Latihan3.Tests\Latihan3.Tests.csproj -c Release
```
