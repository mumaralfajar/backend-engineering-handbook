# Modul 48 — Integrasi & Modernisasi Legacy di ASP.NET Core

> **Track:** ASP.NET Core (C#) · **Bagian VI:** Integrasi · **Level:** Lanjut · **Estimasi:** ±8 jam
>
> **Prasyarat:** [Modul 47 · Integrasi layanan Indonesia](../47-integrasi-layanan-indonesia/README.md)

Di gudang distribusi **PT Jati Rekaan Furnitama** Surabaya (`SBY-DC`), operasional harian masih bergantung pada aplikasi .NET Framework 4.8 dan layanan WCF (Windows Communication Foundation) untuk handheld scanner. Mematikan sistem demi menulis ulang dari nol akan menghentikan pengiriman furnitur proyek hotel.

Modul ini memandu modernisasi bertahap tanpa downtime: memetakan dependency .NET Framework ke .NET 10, memasang [Strangler Fig](../../../05-lampiran/glosarium.md#strangler-fig) dengan YARP, menimbang CoreWCF vs [gRPC](../../../05-lampiran/glosarium.md#grpc), membangun [Anti-Corruption Layer](../../../05-lampiran/glosarium.md#anti-corruption-layer) (ACL) untuk rekonsiliasi stok, serta memanggil stored procedure lama secara aman. Hasilnya memetakan langsung ke fitur `M5-F03` dan `M5-F04` capstone Mini ERP Manufaktur.

## Tujuan pembelajaran

Setelah menyelesaikan modul ini, Anda dapat:

1. Memetakan dependency aplikasi .NET Framework (`System.Web`, `System.ServiceModel`, `EDMX`, dan driver ADO.NET lama) untuk menentukan strategi migrasi bertahap ke .NET 10.
2. Merancang tabel routing [Strangler Fig](../../../05-lampiran/glosarium.md#strangler-fig) berbasis YARP sehingga operasi yang sudah dimodernisasi (`GetBinStock`) diarahkan ke service Inventory .NET 10, sementara operasi yang belum dipindahkan (`ConfirmTransfer`) tetap dilayani WCF lama tanpa mengubah client.
3. Membandingkan trade-off antara CoreWCF dan [gRPC](../../../05-lampiran/glosarium.md#grpc) berdasarkan kebutuhan kompatibilitas protokol SOAP handheld scanner, dukungan lintas platform, dan biaya pemeliharaan jangka panjang.
4. Membangun [Anti-Corruption Layer](../../../05-lampiran/glosarium.md#anti-corruption-layer) untuk rekonsiliasi stok antara ERP dan sistem gudang Surabaya yang melaporkan setiap selisih secara eksplisit tanpa menimpa saldo ERP diam-diam.
5. Menerapkan panggilan stored procedure dan query database [legacy system](../../../05-lampiran/glosarium.md#legacy-system) menggunakan parameter eksplisit (`SqlParameter` atau parameter Dapper) guna mencegah [SQL injection](../../../05-lampiran/glosarium.md#sql-injection).
6. Menguji seluruh aturan routing, rekonsiliasi stok, guard parameter SQL, dan penilaian kesiapan migrasi melalui integration test ASP.NET Core dan skrip verifikasi PowerShell.

## Konsep

### Masalah yang diselesaikan

Dalam ERP manufaktur, risiko terbesar modernisasi bukan sintaks bahasa baru, melainkan **gangguan operasional saat transisi**. Di PT Jati Rekaan Furnitama, modul inti ERP (Purchasing, Production, Accounting, Tax) sudah berjalan di .NET 10 dengan OpenTelemetry, container Linux non-root, dan OIDC. Sebaliknya, gudang Surabaya (`SBY-DC`, `IsLegacyManaged = true`) masih memakai aplikasi .NET Framework 4.8 + WCF SOAP (`basicHttpBinding`) dengan stored procedure SQL Server lama dan kode barang tersendiri (`JT-PPN-01` untuk `RM-JATI-PAPAN`).

Pendekatan "big-bang rewrite" berisiko tinggi: satu selisih perilaku pada `ConfirmTransfer` atau format tanggal handheld cukup menghentikan pengiriman. Membiarkan sistem lama terisolasi selamanya juga mahal karena ketergantungan server Windows, keterbatasan patch keamanan .NET Framework, dan selisih stok yang baru ketahuan saat opname akhir bulan.

Karena itu kita menggabungkan lima pola: pemetaan dependency, proxy [Strangler Fig](../../../05-lampiran/glosarium.md#strangler-fig) dengan YARP, pilihan CoreWCF atau gRPC sesuai kontrak client, [Anti-Corruption Layer](../../../05-lampiran/glosarium.md#anti-corruption-layer) untuk rekonsiliasi stok tanpa menimpa data diam-diam, serta parameterized command untuk stored procedure lama.

```mermaid
flowchart LR
    HH["Handheld Gudang Surabaya"] --> YARP["YARP Reverse Proxy (Strangler Fig)"]
    YARP -->|GetBinStock| INV["Inventory Service (.NET 10)"]
    YARP -->|ConfirmTransfer| WCF["WCF Gudang Lama (.NET Framework)"]
    INV --> REC["Job Rekonsiliasi Stok"]
    WCF --> ACL["Anti-Corruption Layer"]
    ACL --> REC
    WCF --> SP["Stored Procedure DB Lama"]
```

Diagram ini memisahkan tanggung jawab selama masa koeksistensi. Handheld Surabaya hanya memanggil satu alamat YARP, yang meneruskan `GetBinStock` ke Inventory .NET 10 dan mempertahankan `ConfirmTransfer` ke WCF lama. Seluruh data WCF menuju ERP melewati ACL sebelum direkonsiliasi.

> [!NOTE]
> Proyek di [kode/ErpLegacy.slnx](kode/ErpLegacy.slnx) adalah **simulasi offline** agar dapat dijalankan tanpa server WCF .NET Framework 4.8, SQL Server live, atau proxy upstream. Setiap bagian membedakan simulasi `kode/` dari implementasi production (`Yarp.ReverseProxy`, `CoreWCF`, `Grpc.AspNetCore`, `Microsoft.Data.SqlClient`).

### Pemetaan aplikasi .NET Framework dan migrasi bertahap ke .NET 10

Sebelum memindahkan kode, petakan seluruh ketergantungan proyek lama. Mengganti `<TargetFramework>` langsung ke `net10.0` hampir selalu gagal karena sejumlah API .NET Framework tidak tersedia di .NET modern atau terikat Windows.

Periksa lima area utama berikut:

1. **`System.Web`:** ASP.NET MVC 5 / Web API 2 bergantung pada `HttpContext.Current`, `Global.asax`, dan `Session` sinkron. ASP.NET Core memakai `Microsoft.AspNetCore.Http.HttpContext` asynchronous. Paket `Microsoft.AspNetCore.SystemWebAdapters` memungkinkan library bersama menargetkan `netstandard2.0` sementara rute web dipindahkan bertahap lewat YARP.
2. **`System.ServiceModel` (WCF server):** `ServiceHost`, `basicHttpBinding`, dan konfigurasi XML di `web.config` tidak ada di .NET 10. Client WCF tetap tersedia untuk memanggil layanan lama, tetapi sisi server harus pindah ke CoreWCF atau gRPC/REST.
3. **EDMX & `System.Data.SqlClient`:** EF6 Database First (`.edmx`) tidak didukung di EF Core 10. Lakukan `dotnet ef dbcontext scaffold` atau akses stored procedure lama via `Microsoft.Data.SqlClient` dan Dapper selama transisi. Ganti `System.Data.SqlClient` dengan `Microsoft.Data.SqlClient` untuk perbaikan keamanan, performa, dan autentikasi modern.
4. **`packages.config` & `.csproj` lama:** Konversi ke SDK-style `.csproj` dan `PackageReference`, lalu pisahkan logika domain murni ke class library terpisah sebelum memindahkan host.
5. **Fitur khusus Windows:** Registry, COM interop, `System.Drawing.Common`, dan MSMQ mengunci aplikasi ke Windows. Untuk target container Linux (M4), ganti ke padanan lintas platform (RabbitMQ/Azure Service Bus, ImageSharp/SkiaSharp).

| Kategori temuan | Contoh dependency | Strategi migrasi ke .NET 10 | Target arsitektur sementara |
|---|---|---|---|
| Web klasik terikat IIS | `System.Web`, `Global.asax`, Web Forms | Tidak bisa di-port langsung; pasang proxy YARP di depan aplikasi | `NEEDS_YARP_STRANGLER` (migrasi per rute + System.Web Adapters bila perlu berbagi session) |
| Service SOAP/WCF server | `System.ServiceModel` server host | Pindahkan kontrak wajib ke CoreWCF atau rancang ulang endpoint internal ke gRPC | `USE_COREWCF_OR_GRPC` |
| Data access modernizable | `Dapper`, `Microsoft.Data.SqlClient`, logika domain murni | Refactor minimal ke SDK-style project dan target `net10.0` (atau `netstandard2.0` bila dipakai bersama) | `READY_FOR_NET10` |
| ORM lama berbasis XML | EF6 `.edmx` | Scaffold ulang ke EF Core 10 atau isolasi query lama di balik repository interface | Bertahap per bounded context |

Untuk audit otomatis, developer .NET sebelumnya mengenal **.NET Upgrade Assistant**. Menurut dokumentasi resmi Microsoft, tool standalone tersebut kini berstatus **deprecated** dan digantikan **GitHub Copilot app modernization** di Visual Studio (opsi legacy masih tersedia bila Copilot belum dipakai). Apa pun tool yang digunakan, keputusan bagian mana yang di-strangle, dipindah ke CoreWCF, atau dipensiunkan tetap ditentukan engineer setelah verifikasi kontrak client.

Urutan migrasi berisiko paling rendah:

1. **Bekukan kontrak:** Dokumentasikan sampel payload handheld untuk `GetBinStock`, `ConfirmTransfer`, dan `PostAdjustment`.
2. **Isolasi domain:** Ekstrak aturan stok murni ke class library tanpa `System.Web` atau `System.ServiceModel`.
3. **Uji regresi:** Buat integration test atau [contract test](../../../05-lampiran/glosarium.md#contract-test) pembanding output lama vs .NET 10.
4. **Pindahkan jalur baca dulu:** `GetBinStock` aman di-[rollback](../../../05-lampiran/glosarium.md#rollback) dibanding operasi mutasi seperti `ConfirmTransfer`.

### Strangler Fig dengan YARP

**Strangler Fig** mengganti sistem lama bertahap lewat satu titik masuk yang mengalihkan fitur satu per satu. **YARP (Yet Another Reverse Proxy)** adalah library [reverse proxy](../../../05-lampiran/glosarium.md#reverse-proxy) ASP.NET Core dari Microsoft.

Konfigurasi YARP memakai tiga primitif: **Routes** (aturan path/host/header), **Clusters** (kelompok backend beserta load balancing dan health check), dan **Destinations** (URL instance). Dibanding proxy statis terpisah, YARP unggul untuk migrasi .NET karena mendukung pembaruan konfigurasi dinamis lewat C# tanpa restart, berbagi middleware ASP.NET Core (OIDC, rate limiting, OpenTelemetry), serta mendukung HTTP/1.1, HTTP/2, dan HTTP/3.

Pada kasus gudang Surabaya PT Jati Rekaan Furnitama, tabel keputusan routing Strangler Fig diimplementasikan secara ringkas pada `YarpStranglerRouter` di proyek contoh:

```csharp
// File: src/Belajar.LegacyApi/Program.cs
public sealed class YarpStranglerRouter
{
    public string ResolveCluster(string operation) => operation switch
    {
        "GetBinStock" => "inventory-net10",
        "ConfirmTransfer" => "wcf-surabaya-legacy",
        _ => "wcf-surabaya-legacy",
    };
}
```

Perhatikan pilihan **default fallback** pada baris `_ => "wcf-surabaya-legacy"`. Ini adalah prinsip keselamatan krusial dalam pola Strangler Fig: **default-to-legacy** (gagal aman ke sistem lama). Jika ada operasi baru atau nama operasi yang belum tercantum eksplisit dalam daftar rute yang sudah lulus uji (misalnya `PostAdjustment` atau operasi cetak label lama), traffic tetap dialirkan ke layanan yang sudah terbukti berjalan di production. Hanya operasi yang sudah lolos pengujian paralel dan rekonsiliasi — dalam kasus ini `GetBinStock` — yang diarahkan ke cluster `inventory-net10`.

Pada implementasi production menggunakan paket NuGet `Yarp.ReverseProxy`, konfigurasi rute biasanya diletakkan di bagian `ReverseProxy` pada `appsettings.json` atau dikelola melalui `IProxyConfigProvider` kustom:

```json
// Contoh ilustratif konfigurasi appsettings.json untuk YARP (tidak ada di kode/)
{
  "ReverseProxy": {
    "Routes": {
      "get-bin-stock-route": {
        "ClusterId": "inventory-net10",
        "Match": {
          "Path": "/api/warehouse/GetBinStock/{**catch-all}"
        }
      },
      "confirm-transfer-route": {
        "ClusterId": "wcf-surabaya-legacy",
        "Match": {
          "Path": "/api/warehouse/ConfirmTransfer/{**catch-all}"
        }
      },
      "legacy-fallback-route": {
        "ClusterId": "wcf-surabaya-legacy",
        "Order": 100,
        "Match": {
          "Path": "/api/warehouse/{**catch-all}"
        }
      }
    },
    "Clusters": {
      "inventory-net10": {
        "Destinations": {
          "inv-1": { "Address": "https://inventory-service.internal:8443/" }
        }
      },
      "wcf-surabaya-legacy": {
        "Destinations": {
          "wcf-1": { "Address": "http://wcf-sby.internal:8080/" }
        }
      }
    }
  }
}
```

Trade-off dan edge case saat mengoperasikan YARP di depan sistem legacy:

- **Kontrak payload & header:** Handheld scanner sering sensitif terhadap casing JSON, trailing slash, atau header `SOAPAction`. Pertahankan kontrak luar dengan YARP transforms (`AddRequestTransform` / `AddResponseTransform`).
- **Session affinity:** Jika sistem lama memakai in-proc session, aktifkan `SessionAffinity` sementara hingga state dipindahkan ke Redis atau SQL Server.
- **Canary & shadow traffic:** Sebelum cutover penuh `GetBinStock`, gunakan canary release (5% lalu 25% traffic) atau perbandingan log baca kedua backend.
- **Rollback cepat:** Kembalikan rute ke `wcf-surabaya-legacy` cukup melalui reload konfigurasi proxy tanpa deploy ulang client.
- **Timeout & circuit breaker:** Pasang [timeout](../../../05-lampiran/glosarium.md#timeout) eksplisit dan health check pasif/aktif agar WCF yang lambat saat tutup shift tidak menguras thread pool proxy.
- **Boundary autentikasi:** Jika rute baru memakai JWT/OIDC sementara rute lama memakai Windows Auth/cookie, pisahkan policy per route YARP secara tegas.

### WCF ke CoreWCF atau gRPC

Saat memodernisasi bagian server layanan gudang `Legacy.WarehouseService`, tim di ekosistem .NET dihadapkan pada dua pilihan utama: **CoreWCF** atau **ASP.NET Core gRPC**. Keduanya menyelesaikan masalah yang berbeda, dan memilih yang salah bisa membengkakkan biaya proyek secara drastis.

**CoreWCF** membawa ulang sebagian server WCF ke ASP.NET Core agar client lama (misalnya handheld SOAP `BasicHttpBinding`) tetap berjalan tanpa pembaruan perangkat, sementara server pindah ke .NET 10 (termasuk Linux untuk binding HTTP lintas platform; fitur Windows tertentu seperti Kerberos/`NetTcpBinding` klasik tetap punya batasan). Sebaliknya, **gRPC** adalah RPC contract-first modern di atas HTTP/2 dan Protobuf biner: jauh lebih cepat dan lintas bahasa, namun butuh kontrak `.proto` baru serta **tidak kompatibel** dengan client SOAP.

| Dimensi perbandingan | CoreWCF | ASP.NET Core gRPC |
|---|---|---|
| Protokol & format payload | SOAP/XML (`BasicHttpBinding`, subset `WSHttpBinding`/`NetTcpBinding`) | HTTP/2 + Protobuf biner |
| Kompatibilitas client WCF lama | Tinggi (tanpa mengubah kode atau firmware client lama) | Tidak langsung (client harus diperbarui atau lewat gateway/adapter) |
| Usaha migrasi kode server | Rendah–menengah (`[ServiceContract]` dan `[DataContract]` sebagian besar tetap) | Tinggi (kontrak ditulis ulang ke `.proto` dan handler baru) |
| Performa & ukuran payload | Lebih berat karena overhead XML dan envelope SOAP | Sangat ringan dan cepat untuk komunikasi internal antarservice |
| Ketersediaan fitur WCF penuh | Subset fitur utama (tidak semua binding/WS-* didukung) | Tidak relevan; menggunakan fitur standar HTTP/2 modern |
| Cocok untuk | Menjaga layanan bagi client lama yang sulit di-update (handheld scanner, mitra B2B) | Komunikasi internal antarservice baru (mis. `MiniErp.Host` ke `MiniErp.Inventory.Service`) |

Pada arsitektur target Milestone 5 capstone Mini ERP Manufaktur, kita tidak memaksakan satu teknologi untuk semua kasus, melainkan memakai **kombinasi pragmatis keduanya**:

- Jalur eksternal bagi perangkat handheld gudang Surabaya yang belum bisa diperbarui dipertahankan kontrak SOAP-nya lewat **CoreWCF** (varian `Legacy.WarehouseService.CoreWcf` juga berguna agar developer di non-Windows tetap bisa menjalankan simulasi layanan WCF tanpa targeting pack .NET Framework 4.8).
- Komunikasi internal antara monolith ERP (`MiniErp.Host`) dan service baru (`MiniErp.Inventory.Service`) sepenuhnya memakai **gRPC**.
- Setiap panggilan dari service Inventory .NET 10 ke WCF lama melewati **SOAP adapter / ACL** agar perubahan di sisi legacy tidak menyebar ke kode domain ERP.

Kelemahan yang harus Anda terima secara sadar ketika memakai CoreWCF adalah risiko **dual maintenance**: selama client lama belum diganti, tim harus memelihara kontrak SOAP sekaligus kontrak gRPC/REST. Karena itu, tetapkan batas waktu dan rencana sunset perangkat handheld sejak hari pertama proyek dimulai; CoreWCF adalah jembatan transisi yang sangat berharga, bukan tujuan akhir arsitektur baru.

### Anti-Corruption Layer dan rekonsiliasi stok

**Anti-Corruption Layer (ACL)** adalah lapisan penerjemah yang ditempatkan di antara model domain modern dan sistem lama/eksternal agar terminologi, struktur data, kode status numerik, atau keanehan tipe data sistem lama tidak "mencemari" kode domain baru. Istilah ini berasal dari Domain-Driven Design (DDD) dan merupakan pasangan alami dari Strangler Fig.

Pada PT Jati Rekaan Furnitama, contoh paling nyata mengapa ACL mutlak diperlukan adalah ketidakcocokan representasi data antara ERP modern dan WCF gudang Surabaya:

- **Kode item (SKU):** ERP memakai format terstruktur seperti `RM-JATI-PAPAN`, sedangkan tabel database gudang lama memakai kode pendek `JT-PPN-01`. ACL menyimpan tabel pemetaan dua arah (`MapToErpSku` dan `MapToLegacySku`) dan menolak atau menandai kode tak dikenal secara eksplisit alih-alih meneruskannya mentah-mentah.
- **Satuan dan presisi kuantitas:** ERP menyimpan kuantitas sebagai `decimal(18,4)` beserta `BaseUom` (`m3`, `pcs`, `lembar`). Sistem lama mungkin mengembalikan integer atau bilangan bulat dalam satuan kotak (`box`). Konversi satuan dilakukan di dalam ACL menggunakan aturan `UomConversion` agar unit tidak tertukar sepuluh atau seratus kali lipat.
- **Format waktu dan status:** Kolom tanggal pada database lama sering berupa `datetime` tanpa informasi zona waktu (biasanya waktu lokal server `Asia/Jakarta`) atau kode status numerik (`1`, `2`, `9`). ACL mengonversi waktu ke `DateTimeOffset` UTC dan memetakan status numerik menjadi enum domain yang bermakna sebelum masuk ke aplikasi ERP.
- **Ketiadaan idempotency di sistem lama:** Saat jaringan gudang putus-sambung, panggilan ulang `ConfirmTransfer` ke WCF berisiko mencatat mutasi ganda. ACL berperan menempelkan atau melacak `Idempotency-Key` / `transferNumber` di sisi ERP sebelum meneruskan perintah.

Salah satu tugas terpenting ACL pada Milestone 5 (`M5-F03`) adalah menjalankan **rekonsiliasi stok** antara saldo ERP (`ErpStock`) dan laporan stok dari layanan WCF Surabaya (`WcfSurabayaStock`). Mari kita lihat implementasi simulasi `WcfWarehouseAcl` di proyek `kode/`:

```csharp
// File: src/Belajar.LegacyApi/Program.cs
public sealed class WcfWarehouseAcl
{
    public object Reconcile(Dictionary<string, int> erp, Dictionary<string, int> wcf)
    {
        var discrepancies = new List<object>();
        foreach (var (sku, erpQty) in erp)
        {
            var wcfQty = wcf.GetValueOrDefault(sku, 0);
            if (erpQty != wcfQty)
            {
                discrepancies.Add(new { sku, erpQty, wcfQty, delta = erpQty - wcfQty });
            }
        }
        return new
        {
            matched = discrepancies.Count == 0,
            overwritten = false,
            discrepancies,
        };
    }
}
```

Ada dua prinsip desain penting yang tercermin dari kode ringkas di atas, sekaligus satu keterbatasan yang perlu Anda sadari untuk skenario production:

1. **Laporkan selisih, jangan timpa diam-diam (`overwritten = false`):** Jika ERP mencatat 50 unit `KAYU-JATI` sementara WCF Surabaya melaporkan 47 unit, ACL mengembalikan `matched: false`, `overwritten: false`, dan daftar selisih dengan `delta = 3`. Mengapa ERP tidak boleh otomatis mengubah 50 menjadi 47? Karena selisih 3 unit bisa berarti barang memang hilang di gudang, pencurian, salah hitung fisik, atau ada dokumen Work Order/Transfer yang sedang dalam perjalanan (`TRANSIT`) dan belum selesai di-posting oleh salah satu sistem. Menimpa angka diam-diam menghancurkan jejak audit persediaan (`BR-17` dan `J-12` di dokumen capstone).
2. **Edge case SKU hanya ada di WCF:** Perhatikan bahwa loop `foreach (var (sku, erpQty) in erp)` pada kode simulasi saat ini **hanya memeriksa key yang ada di dictionary `erp`**. Jika sebuah SKU tercatat di WCF Surabaya (`wcf`) tetapi sama sekali tidak ada di `erp` (misalnya akibat kode legacy belum di-mapping di tabel ACL atau transaksi barang baru masuk di gudang lama), loop tersebut akan melewatkannya. Di sistem production, Anda wajib melakukan **union** terhadap kedua himpunan key (`erp.Keys.Union(wcf.Keys, StringComparer.OrdinalIgnoreCase)`) atau memeriksa key yatim di sisi WCF secara terpisah agar selisih "barang ada di gudang lama tetapi tidak dikenal ERP" tetap muncul dalam laporan rekonsiliasi.
3. **Presisi tipe data kuantitas:** Proyek contoh memakai `Dictionary<string, int>` agar payload JSON dan test tetap ringkas. Untuk barang seperti kayu jati (`m3`), cat (`liter`), atau kain (`meter`) di PT Jati Rekaan Furnitama, sistem production wajib memakai `decimal` (bukan `int`, dan **tidak pernah** `double`/`float`) sesuai aturan `BR-01` dan konvensi uang/kuantitas repositori ini.

### Integrasi stored procedure dan database lama secara aman

Selama masa Strangler Fig yang bisa berlangsung berbulan-bulan, service .NET 10 sering tetap perlu membaca atau memanggil stored procedure di database SQL Server milik sistem gudang lama — misalnya `sp_GetStock` atau `sp_PostAdjustment`. Integrasi database lama menyimpan dua kelas risiko besar: **keamanan (SQL injection)** dan **kopling skema (schema coupling)**.

Aturan paling keras untuk keamanan database lama adalah **selalu gunakan parameterized command**. Jangan pernah merangkai input pengguna ke teks perintah SQL atau perintah `EXEC` dengan string concatenation atau string interpolation (`$"EXEC sp_GetStock '{sku}'"`). Pada ADO.NET (`Microsoft.Data.SqlClient`), tetapkan `CommandType = CommandType.StoredProcedure`, isi nama stored procedure saja di `CommandText`, lalu kirim semua argumen lewat `SqlParameter` bertipe eksplisit (`SqlDbType.NVarChar`, ukuran panjang kolom, dan nilai):

```csharp
// Contoh ilustratif panggilan stored procedure aman dengan Microsoft.Data.SqlClient (tidak ada di kode/)
await using var connection = new SqlConnection(connectionString);
await using var command = new SqlCommand("dbo.sp_GetStock", connection)
{
    CommandType = CommandType.StoredProcedure,
    CommandTimeout = 10,
};

command.Parameters.Add("@Sku", SqlDbType.NVarChar, 50).Value = legacySku;
command.Parameters.Add("@WarehouseCode", SqlDbType.NVarChar, 20).Value = "SBY-DC";

await connection.OpenAsync(ct);
await using var reader = await command.ExecuteReaderAsync(ct);
```

Mengapa menetapkan `SqlDbType` dan panjang kolom lebih baik daripada `AddWithValue`? Karena `AddWithValue` menebak tipe dan panjang string dari nilai runtime sehingga memicu query plan cache bloat dan implicit conversion yang mematikan index SQL Server.

Jika memakai [Dapper](../../../05-lampiran/glosarium.md#dapper), kirim objek parameter anonim atau `DynamicParameters` dengan `commandType: CommandType.StoredProcedure`. Beri akun SQL Server service .NET 10 prinsip least privilege (hanya `EXECUTE` pada stored procedure terkait, bukan `db_owner`).

Terakhir, isolasi skema: bungkus panggilan stored procedure di repository ACL, petakan kolom lama (`KD_BRG`, `JML_AKHIR`, `TGL_UPD`) ke DTO domain, dan jangan biarkan `DataTable`/`DataSet` bocor ke lapisan aplikasi.

## Praktik

Pada bagian ini kita menelusuri seluruh file yang ada di dalam `01-aspnet-core/bagian-6-integrasi/48-integrasi-dan-modernisasi-legacy/kode/` dan memastikan Anda memahami bagaimana setiap komponen bekerja dan diuji.

### Langkah 1 · Memeriksa struktur solution dan konfigurasi proyek

Struktur folder `kode/` sengaja dibuat minimal agar fokus pada pola routing Strangler Fig dan ACL rekonsiliasi stok:

```text
kode/
├── ErpLegacy.slnx
├── uji.ps1
├── src/
│   └── Belajar.LegacyApi/
│       ├── Belajar.LegacyApi.csproj
│       └── Program.cs
└── tests/
    └── Belajar.LegacyApi.Tests/
        ├── Belajar.LegacyApi.Tests.csproj
        └── LegacyIntegrationTests.cs
```

Lihat isi file solution modern berformat `.slnx` di `kode/ErpLegacy.slnx`:

```xml
// File: ErpLegacy.slnx
<Solution>
  <Project Path="src/Belajar.LegacyApi/Belajar.LegacyApi.csproj" />
  <Project Path="tests/Belajar.LegacyApi.Tests/Belajar.LegacyApi.Tests.csproj" />
</Solution>
```

Proyek web API menargetkan `net10.0`, mengaktifkan nullable reference types, dan memperlakukan warning sebagai error sesuai konvensi repositori:

```xml
// File: src/Belajar.LegacyApi/Belajar.LegacyApi.csproj
<Project Sdk="Microsoft.NET.Sdk.Web">
  <PropertyGroup>
    <TargetFramework>net10.0</TargetFramework>
    <ImplicitUsings>enable</ImplicitUsings>
    <Nullable>enable</Nullable>
    <TreatWarningsAsErrors>true</TreatWarningsAsErrors>
  </PropertyGroup>
</Project>
```

Perhatikan bahwa `Belajar.LegacyApi.csproj` tidak menambahkan package eksternal (seperti `Yarp.ReverseProxy` atau `Microsoft.Data.SqlClient`). Ini disengaja agar Anda bisa mempelajari logika inti pemetaan cluster, rekonsiliasi tanpa silent overwrite, dan pola pengujian `WebApplicationFactory` secara deterministik tanpa ketergantungan jaringan atau server WCF/SQL Server lokal.

### Langkah 2 · Menelusuri Minimal API, router Strangler Fig, dan ACL rekonsiliasi

Buka `kode/src/Belajar.LegacyApi/Program.cs`. File ini memuat pendaftaran service, dua endpoint HTTP, DTO request, dan dua class utama (`YarpStranglerRouter` dan `WcfWarehouseAcl`):

```csharp
// File: src/Belajar.LegacyApi/Program.cs
var builder = WebApplication.CreateBuilder(args);
builder.Services.AddSingleton<YarpStranglerRouter>();
builder.Services.AddSingleton<WcfWarehouseAcl>();

var app = builder.Build();

app.MapGet("/api/legacy/route/{operation}", (string operation, YarpStranglerRouter router) =>
    Results.Ok(new { operation, cluster = router.ResolveCluster(operation) }));

app.MapPost("/api/legacy/wcf/reconcile", (StockReconcileRequest req, WcfWarehouseAcl acl) =>
    Results.Ok(acl.Reconcile(req.ErpStock, req.WcfSurabayaStock)));

app.Run();

public partial class Program;

public sealed record StockReconcileRequest(Dictionary<string, int> ErpStock, Dictionary<string, int> WcfSurabayaStock);

public sealed class YarpStranglerRouter
{
    public string ResolveCluster(string operation) => operation switch
    {
        "GetBinStock" => "inventory-net10",
        "ConfirmTransfer" => "wcf-surabaya-legacy",
        _ => "wcf-surabaya-legacy",
    };
}

public sealed class WcfWarehouseAcl
{
    public object Reconcile(Dictionary<string, int> erp, Dictionary<string, int> wcf)
    {
        var discrepancies = new List<object>();
        foreach (var (sku, erpQty) in erp)
        {
            var wcfQty = wcf.GetValueOrDefault(sku, 0);
            if (erpQty != wcfQty)
            {
                discrepancies.Add(new { sku, erpQty, wcfQty, delta = erpQty - wcfQty });
            }
        }
        return new
        {
            matched = discrepancies.Count == 0,
            overwritten = false,
            discrepancies,
        };
    }
}
```

Beberapa hal penting yang layak dicatat saat membaca implementasi di atas:

- **`AddSingleton` aman di sini** karena baik `YarpStranglerRouter` maupun `WcfWarehouseAcl` tidak menyimpan mutable state per request. Di aplikasi production yang mengakses `DbContext` atau SOAP client ber-state, gunakan lifetime `Scoped` atau `IHttpClientFactory` agar terhindar dari captive dependency dan masalah concurrency.
- **`public partial class Program;`** wajib dideklarasikan pada Minimal API dengan top-level statements agar proyek test dapat menggunakan `WebApplicationFactory<Program>` untuk meng-host aplikasi di memori tanpa membuka port TCP sungguhan.
- **Keterbatasan simulasi vs production:** `GET /api/legacy/route/{operation}` hanya mengembalikan nama cluster tujuan dalam format JSON untuk mendemonstrasikan aturan keputusan Strangler Fig, bukan melakukan forwarding HTTP aktual ke server upstream. Begitu pula `POST /api/legacy/wcf/reconcile` menerima kedua snapshot stok langsung dari body request, bukan memanggil endpoint SOAP WCF Surabaya dan query SQL Server secara live.

### Langkah 3 · Memeriksa konfigurasi test dan dependency versi ter-pin

File proyek test `kode/tests/Belajar.LegacyApi.Tests/Belajar.LegacyApi.Tests.csproj` mengunci (pin) seluruh versi package secara eksplisit tanpa wildcard:

```xml
// File: tests/Belajar.LegacyApi.Tests/Belajar.LegacyApi.Tests.csproj
<Project Sdk="Microsoft.NET.Sdk">
  <PropertyGroup>
    <TargetFramework>net10.0</TargetFramework>
    <ImplicitUsings>enable</ImplicitUsings>
    <Nullable>enable</Nullable>
    <TreatWarningsAsErrors>true</TreatWarningsAsErrors>
    <IsPackable>false</IsPackable>
    <IsTestProject>true</IsTestProject>
  </PropertyGroup>
  <ItemGroup>
    <ProjectReference Include="..\..\src\Belajar.LegacyApi\Belajar.LegacyApi.csproj" />
    <PackageReference Include="Microsoft.AspNetCore.Mvc.Testing" Version="10.0.15" />
    <PackageReference Include="Microsoft.NET.Test.Sdk" Version="18.12.1" />
    <PackageReference Include="xunit" Version="2.9.3" />
    <PackageReference Include="xunit.runner.visualstudio" Version="3.1.5" />
  </ItemGroup>
</Project>
```

Perhatikan bahwa test project menggunakan xUnit 2.9.3 bawaan repositori tanpa library assertion berlisensi komersial seperti FluentAssertions v8. Seluruh verifikasi memakai `Assert.*` standar xUnit.

### Langkah 4 · Menelusuri integration test end-to-end

Buka `kode/tests/Belajar.LegacyApi.Tests/LegacyIntegrationTests.cs`:

```csharp
// File: tests/Belajar.LegacyApi.Tests/LegacyIntegrationTests.cs
using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using Microsoft.AspNetCore.Mvc.Testing;
using Xunit;

namespace Belajar.LegacyApi.Tests;

public sealed class LegacyIntegrationTests : IClassFixture<WebApplicationFactory<Program>>
{
    private readonly HttpClient _client;

    public LegacyIntegrationTests(WebApplicationFactory<Program> factory)
    {
        _client = factory.CreateClient();
    }

    [Fact]
    public async Task YarpStranglerRoutesGetBinStockToNewAndConfirmTransferToLegacy()
    {
        var r1 = await _client.GetFromJsonAsync<JsonElement>("/api/legacy/route/GetBinStock");
        var r2 = await _client.GetFromJsonAsync<JsonElement>("/api/legacy/route/ConfirmTransfer");

        Assert.Equal("inventory-net10", r1.GetProperty("cluster").GetString());
        Assert.Equal("wcf-surabaya-legacy", r2.GetProperty("cluster").GetString());
    }

    [Fact]
    public async Task WcfReconcileReportsDiscrepanciesWithoutSilentOverwrite()
    {
        var res = await _client.PostAsJsonAsync("/api/legacy/wcf/reconcile", new
        {
            erpStock = new Dictionary<string, int> { ["KAYU-JATI"] = 50, ["MDF-12"] = 20 },
            wcfSurabayaStock = new Dictionary<string, int> { ["KAYU-JATI"] = 47, ["MDF-12"] = 20 },
        });
        Assert.Equal(HttpStatusCode.OK, res.StatusCode);
        var json = await res.Content.ReadFromJsonAsync<JsonElement>();
        Assert.False(json.GetProperty("matched").GetBoolean());
        Assert.False(json.GetProperty("overwritten").GetBoolean());
        Assert.Equal(1, json.GetProperty("discrepancies").GetArrayLength());
    }
}
```

Test pertama membuktikan perilaku inti Strangler Fig (`GetBinStock` diarahkan ke `inventory-net10`, sedangkan `ConfirmTransfer` tetap ke `wcf-surabaya-legacy`). Test kedua mengirimkan data dua SKU (`KAYU-JATI` berselisih 3 unit dan `MDF-12` cocok) untuk memastikan endpoint mengembalikan `HTTP 200 OK`, menandai `matched = false`, menjaga `overwritten = false`, dan melaporkan tepat 1 entri selisih.

### Langkah 5 · Memeriksa skrip verifikasi PowerShell

Skrip `kode/uji.ps1` membungkus eksekusi `dotnet test` dalam konfigurasi `Release` dengan penghentian otomatis jika terjadi error:

```powershell
# File: kode/uji.ps1
$ErrorActionPreference = 'Stop'
Push-Location $PSScriptRoot
try {
    dotnet test ErpLegacy.slnx -c Release
    if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
    Write-Host 'LULUS ErpLegacy.slnx'
} finally {
    Pop-Location
}
```

Penggunaan `try ... finally { Pop-Location }` memastikan direktori kerja terminal Anda selalu kembali ke posisi semula meskipun build atau test gagal.

### Menjalankan dan menguji

Dari direktori root modul (`01-aspnet-core/bagian-6-integrasi/48-integrasi-dan-modernisasi-legacy/`), jalankan skrip pengujian utama di PowerShell:

```powershell
pwsh -NoProfile -File .\kode\uji.ps1
```

Hasil yang diharapkan:

```text
  Determining projects to restore...
  All projects are up-to-date for restore.
  Belajar.LegacyApi -> ...\kode\src\Belajar.LegacyApi\bin\Release\net10.0\Belajar.LegacyApi.dll
  Belajar.LegacyApi.Tests -> ...\kode\tests\Belajar.LegacyApi.Tests\bin\Release\net10.0\Belajar.LegacyApi.Tests.dll
Test run for ...\kode\tests\Belajar.LegacyApi.Tests\bin\Release\net10.0\Belajar.LegacyApi.Tests.dll (.NETCoreApp,Version=v10.0)
A total of 1 test files matched the specified pattern.

Passed!  - Failed:     0, Passed:     2, Skipped:     0, Total:     2, Duration: 529 ms - Belajar.LegacyApi.Tests.dll (net10.0)
LULUS ErpLegacy.slnx
```

Untuk mencoba API secara interaktif memakai curl atau browser, Anda dapat menyalakan `Belajar.LegacyApi` langsung lalu mengirim request lokal:

```powershell
dotnet run --project .\kode\src\Belajar.LegacyApi\Belajar.LegacyApi.csproj
```

Pada jendela PowerShell kedua (sesuaikan port bila berbeda dari keluaran console), uji kedua endpoint:

```powershell
Invoke-RestMethod -Uri "http://localhost:5000/api/legacy/route/GetBinStock"
Invoke-RestMethod -Method Post -Uri "http://localhost:5000/api/legacy/wcf/reconcile" `
  -ContentType "application/json" `
  -Body '{"erpStock":{"KAYU-JATI":50,"MDF-12":20},"wcfSurabayaStock":{"KAYU-JATI":47,"MDF-12":20}}'
```

## Konvensi & best practice production

Ketika Anda menerjemahkan konsep modul ini dari proyek simulasi `kode/` ke sistem ERP production PT Jati Rekaan Furnitama, terapkan standar operasional berikut:

- **Satu sumber kebenaran per operasi pada setiap waktu (single writer):** Selama fase koeksistensi, setiap mutasi data (misalnya `ConfirmTransfer`) hanya boleh memiliki satu pemilik tulis resmi. Jangan menulis ke tabel ERP dan database WCF secara paralel dari dua service berbeda tanpa mekanisme outbox atau rekonsiliasi yang jelas; dual write tanpa koordinasi pasti menimbulkan inkonsistensi saat salah satu koneksi gagal.
- **Pisahkan class dan gunakan file-scoped namespace:** Proyek contoh `Program.cs` menggabungkan beberapa class agar mudah dibaca sekaligus. Pada capstone (`MiniErp.*`), pisahkan router config provider, SOAP ACL adapter, reconciler, dan DTO ke file tersendiri memakai file-scoped namespace sesuai konvensi .NET.
- **Telemetri khusus migrasi (migration observability):** Pasang metric dan label log di YARP serta ACL yang mencatat cluster tujuan (`inventory-net10` vs `wcf-surabaya-legacy`), jumlah selisih rekonsiliasi harian, durasi panggilan WCF, dan persentase error. Tanpa metric perbandingan ini, tim tidak pernah punya bukti objektif bahwa sistem baru siap menggantikan sistem lama.
- **Kontrol versi kontrak dan golden test:** Simpan contoh request/response SOAP dari handheld scanner nyata sebagai fixture test. Setiap kali melakukan refactor pada CoreWCF atau ACL, jalankan test perbandingan payload untuk memastikan tidak ada namespace XML, casing tag, atau format tanggal yang berubah diam-diam.
- **Batas waktu dan resilience pada klien legacy:** Sistem lama umumnya lebih rentan hang dibandingkan service baru. Konfigurasikan timeout ketat, [circuit breaker](../../../05-lampiran/glosarium.md#circuit-breaker), dan kebijakan [retry](../../../05-lampiran/glosarium.md#retry) selektif (hanya untuk operasi idempotent seperti `GetBinStock`, jangan pernah auto-retry `PostAdjustment` tanpa kunci idempotency) pada `HttpClient`/WCF client yang menuju gudang Surabaya.
- **Rencana penghentian (decommission criteria):** Setiap adapter ACL dan rule Strangler Fig wajib memiliki kondisi sunset yang terdokumentasi di ADR (Architecture Decision Record) — misalnya "rute `ConfirmTransfer` dimatikan setelah 30 hari berturut-turut dengan nol selisih rekonsiliasi dan seluruh 25 handheld telah di-update".

> [!IMPORTANT]
> **Di production:** Saat menjalankan Strangler Fig dengan YARP, pertahankan kontrak payload endpoint yang sudah dipakai perangkat handheld gudang dan jalankan rekonsiliasi stok harian untuk memastikan tidak ada penyimpangan saldo fisik.

> [!CAUTION]
> **Keamanan:** Jangan memberikan hak `db_owner` pada akun database yang dipakai service .NET 10 untuk mengakses stored procedure sistem lama. Batasi izin hanya ke `EXECUTE` pada daftar stored procedure yang terverifikasi, aktifkan enkripsi TLS ke SQL Server, dan simpan connection string di Azure Key Vault atau secret manager (bukan di `appsettings.json` yang di-commit).

## Kesalahan umum (anti-pattern)

Berikut empat kesalahan paling sering ditemui tim backend saat mengintegrasikan dan memodernisasi sistem legacy .NET.

### 1. Menimpa saldo ERP otomatis saat rekonsiliasi menemukan selisih

Banyak tim tergoda menyelesaikan perbedaan angka antara ERP dan WCF gudang lama dengan menyalin paksa nilai dari sistem lama ke tabel saldo ERP agar laporan harian terlihat "hijau".

```csharp
// Contoh ilustratif (salah - tidak untuk dijalankan)
foreach (var (sku, wcfQty) in wcfStock)
{
    // Bahaya: menyapu jejak selisih dan potensi barang hilang
    erpStock[sku] = wcfQty;
}
```

Akibatnya: selisih akibat pencurian, kerusakan barang di gudang, salah catat Work Order, atau transfer yang sedang berada di gudang `TRANSIT` terhapus tanpa meninggalkan jejak investigasi. Saat audit akhir tahun atau stock opname (`BR-17`), selisih persediaan dan nilai buku akuntansi tidak dapat ditelusuri lagi.

```csharp
// File: src/Belajar.LegacyApi/Program.cs (benar - laporkan tanpa menimpa)
var discrepancies = new List<object>();
foreach (var (sku, erpQty) in erp)
{
    var wcfQty = wcf.GetValueOrDefault(sku, 0);
    if (erpQty != wcfQty)
    {
        discrepancies.Add(new { sku, erpQty, wcfQty, delta = erpQty - wcfQty });
    }
}
return new
{
    matched = discrepancies.Count == 0,
    overwritten = false,
    discrepancies,
};
```

> [!WARNING]
> **Jebakan:** Menimpa stok ERP dengan angka dari sistem gudang lama secara otomatis saat rekonsiliasi akan menutupi selisih akibat barang hilang atau selisih pencatatan WO, sehingga audit inventory gagal.

### 2. Memanggil stored procedure legacy dengan string concatenation

Saat bermigrasi cepat dari kode ADO.NET tua, developer kadang menyalin pola merangkai teks `EXEC` dengan nilai input pengguna.

```csharp
// Contoh ilustratif (salah - rawan SQL injection)
var sql = $"EXEC dbo.sp_GetStock '{warehouseCode}', '{sku}'";
await using var cmd = new SqlCommand(sql, connection);
```

Akibatnya: karakter kutip tunggal atau perintah SQL berbahaya pada parameter `sku` (misalnya `JATI'; DROP TABLE StockBalance;--`) langsung dieksekusi oleh SQL Server sebagai kode. Selain itu, setiap variasi nilai parameter menciptakan teks SQL unik yang mengotori plan cache SQL Server.

```csharp
// Contoh ilustratif (benar - CommandType.StoredProcedure + SqlParameter bertipe eksplisit)
await using var cmd = new SqlCommand("dbo.sp_GetStock", connection)
{
    CommandType = CommandType.StoredProcedure,
    CommandTimeout = 10,
};
cmd.Parameters.Add("@WarehouseCode", SqlDbType.NVarChar, 20).Value = warehouseCode;
cmd.Parameters.Add("@Sku", SqlDbType.NVarChar, 50).Value = sku;
```

### 3. Mengarahkan seluruh rute tak dikenal langsung ke service baru

Sebagian tim konfigurasi YARP mengatur rule fallback wildcard langsung menuju service .NET 10 baru saat masih sebagian endpoint saja yang selesai dibangun.

```csharp
// Contoh ilustratif (salah - default fallback mengarah ke service yang belum lengkap)
public string ResolveCluster(string operation) => operation switch
{
    "ConfirmTransfer" => "wcf-surabaya-legacy",
    _ => "inventory-net10",
};
```

Akibatnya: operasi legacy yang belum terinventarisasi — seperti fungsi darurat cetak ulang label palet atau `PostAdjustment` saat tutup shift malam — tiba-tiba mengembalikan `HTTP 404` atau error di handheld scanner karena service baru belum mengimplementasikannya.

```csharp
// File: src/Belajar.LegacyApi/Program.cs (benar - default-to-legacy)
public string ResolveCluster(string operation) => operation switch
{
    "GetBinStock" => "inventory-net10",
    "ConfirmTransfer" => "wcf-surabaya-legacy",
    _ => "wcf-surabaya-legacy",
};
```

### 4. Membiarkan kode barang dan tipe WCF lama bocor ke domain ERP

Alih-alih membuat penerjemah ACL di lapisan Infrastructure, tim memakai class proxy hasil generate `svcutil` / Connected Service SOAP secara langsung di dalam handler atau entity domain ERP.

```csharp
// Contoh ilustratif (salah - domain bergantung pada kontrak SOAP eksternal)
public sealed class StockService
{
    public Task CheckStockAsync(WcfProxy.BinStockSoapDto legacyItem)
    {
        // Nama field JT-PPN-01 dan kode status numerik menyebar ke seluruh service
        return ProcessAsync(legacyItem.KD_BRG, legacyItem.STS_NUM);
    }
}
```

Akibatnya: setiap perubahan kecil pada WSDL layanan gudang lama memaksa kompilasi ulang dan refactor luas di seluruh aplikasi ERP. Lebih parah lagi, ketika layanan WCF akhirnya dimatikan, tim masih terjebak dengan kosakata dan struktur XML legacy di inti bisnis. Solusinya adalah mengonversi `BinStockSoapDto` menjadi model domain bersih (`RM-JATI-PAPAN`, enum status eksplisit) tepat di batas `WcfWarehouseAcl`.

## Di dunia nyata

Pada **PT Jati Rekaan Furnitama**, kondisi gudang distribusi Surabaya mencerminkan pola yang sangat umum di industri manufaktur, logistik, ritel grosir, dan perusahaan distribusi menengah di Indonesia. Banyak aplikasi inti gudang atau timbangan truk dibangun antara tahun 2010–2017 memakai .NET Framework 4.x, WCF, dan SQL Server lokal dengan puluhan stored procedure yang menyimpan aturan bisnis penting tanpa dokumentasi lengkap.

Ketika manajemen memutuskan memodernisasi sistem ke .NET 10 dan cloud, tim engineering jarang mendapat izin menghentikan operasional gudang barang jadi untuk migrasi total. Tim yang berhasil biasanya membagi proyek menjadi tiga gelombang realistis:

1. **Gelombang observasi dan perlindungan batas (Minggu 1–3):** Memasang YARP di depan IIS/WCF Surabaya dengan 100% traffic masih menuju legacy, mencatat pola pemanggilan nyata dari perangkat handheld, dan menyalakan job rekonsiliasi stok harian berbasis ACL untuk mengukur baseline selisih stok sebelum perubahan apa pun dilakukan. Di sinilah sering terungkap bahwa selisih antara gudang dan ERP sudah terjadi sejak lama akibat jam server lokal tidak sinkron atau transfer menggantung.
2. **Gelombang ekstraksi jalur baca (Minggu 4–8):** Memindahkan query baca berfrekuensi tinggi seperti `GetBinStock` ke service Inventory .NET 10 yang membaca proyeksi data tersinkronisasi atau endpoint baca cepat. Beban CPU pada server WCF lama langsung turun drastis sementara risiko korupsi data minimal.
3. **Gelombang migrasi tulis dan pemensiunan bertahap:** Operasi tulis seperti `PostAdjustment` dan `ConfirmTransfer` dipindahkan satu per satu hanya setelah kontrak idempotency, penanganan retry handheld, dan prosedur rollback teruji penuh di staging bersama perwakilan staf gudang.

Di dunia nyata, tantangan tersulit sering kali bukan menulis kode YARP atau CoreWCF, melainkan disiplin organisasi: menahan diri untuk tidak mengubah kontrak handheld sebelum jadwal upgrade perangkat tiba, serta membangun kepercayaan tim gudang dan finance melalui laporan rekonsiliasi harian yang jujur alih-alih menutupi selisih.

## Latihan

Kerjakan keempat latihan berikut secara mandiri di luar folder `solusi/`. Setiap file solusi di `solusi/latihan-N/` menggunakan fitur single-file app .NET 10 sehingga dapat langsung dijalankan dengan perintah `dotnet run <NamaFile>.cs`.

1. **[Dasar] YARP Strangler Route Table:** Implementasikan fungsi `ResolveCluster(string op)` yang memetakan operasi `GetBinStock` ke `inventory-net10`, `ConfirmTransfer` ke `wcf-surabaya-legacy`, dan semua operasi lain secara default ke `wcf-surabaya-legacy`. Bandingkan dengan [solusi/latihan-1](solusi/latihan-1/README.md).
   - *Kriteria selesai:* `dotnet run .\solusi\latihan-1\YarpStranglerRouteTable.cs` mencetak `LULUS YarpStranglerRouteTable` dan tidak melempar exception untuk operasi yang sudah maupun belum dipetakan.
2. **[Menengah] WCF Stock Reconciler:** Bandingkan dictionary stok ERP dan stok WCF gudang Surabaya (`JATI` dan `MDF`), kumpulkan daftar SKU yang berselisih, dan pastikan nilai di dictionary ERP tidak berubah sama sekali setelah rekonsiliasi. Sebagai pengembangan mandiri, tambahkan juga pemeriksaan SKU yang hanya muncul di dictionary WCF. Bandingkan dengan [solusi/latihan-2](solusi/latihan-2/README.md).
   - *Kriteria selesai:* `dotnet run .\solusi\latihan-2\WcfStockReconciler.cs` mencetak `LULUS WcfStockReconciler`, melaporkan tepat satu selisih (`JATI`), dan memastikan `erp["JATI"]` tetap bernilai `50`.
3. **[Menengah] Legacy Stored Proc Param Guard:** Buat fungsi `IsSafeStoredProcCall(string sql, bool usesSqlParameters)` yang menolak pemanggilan stored procedure tanpa parameter SQL maupun yang merangkai literal string di dalam perintah `EXEC`. Perhatikan pula celah presedensi operator `&&` dan `||` pada ekspresi boolean saat Anda mengembangkannya ke validator allowlist produksi — pada solusi latihan, nilai `"EXEC sp_GetStock @sku"` dengan `usesSqlParameters = true` masih lolos karena tidak mengandung tanda kutip tunggal `'`, jadi untuk versi yang lebih ketat pastikan nama stored procedure sendiri hanya mengandung karakter identifier yang valid. Bandingkan dengan [solusi/latihan-3](solusi/latihan-3/README.md).
   - *Kriteria selesai:* `dotnet run .\solusi\latihan-3\LegacyStoredProcParamGuard.cs` mencetak `LULUS LegacyStoredProcParamGuard`, menolak `"EXEC sp_GetStock 'JATI'"` dengan `usesSqlParameters = false`, dan menerima `"sp_GetStock"` dengan `usesSqlParameters = true`.
4. **[Tantangan] .NET Migration Readiness Scorer:** Evaluasi daftar dependency sebuah proyek .NET Framework untuk mengembalikan rekomendasi strategi migrasi: `NEEDS_YARP_STRANGLER` jika masih bergantung pada `System.Web`, `USE_COREWCF_OR_GRPC` jika masih memuat `System.ServiceModel` (server WCF), dan `READY_FOR_NET10` jika tidak memiliki keduanya. Uji juga kasus kombinasi `["System.Web", "System.ServiceModel"]` untuk memastikan prioritas aturan tepat. Bandingkan dengan [solusi/latihan-4](solusi/latihan-4/README.md).
   - *Kriteria selesai:* `dotnet run .\solusi\latihan-4\DotnetMigrationReadinessScorer.cs` mencetak `LULUS DotnetMigrationReadinessScorer` untuk ketiga kombinasi dependency uji.

## Ringkasan

- Memodernisasi aplikasi .NET Framework + WCF secara "big-bang" berisiko tinggi bagi operasional gudang; audit dependency (`System.Web`, `System.ServiceModel`, `EDMX`, `System.Data.SqlClient`) lebih dulu dan pisahkan logika domain inti ke class library netral.
- Pola **Strangler Fig** dengan **YARP** memindahkan rute seperti `GetBinStock` ke .NET 10 sementara `ConfirmTransfer` dan rute tak dikenal (default-to-legacy) tetap dilayani WCF tanpa mengubah client handheld.
- Pilih **CoreWCF** bila Anda harus menjaga kompatibilitas protokol SOAP/WCF untuk client lama yang belum dapat diperbarui, dan pilih **gRPC** untuk komunikasi internal baru berkecepatan tinggi berbasis HTTP/2 dan Protobuf.
- **Anti-Corruption Layer (ACL)** menerjemahkan kode SKU, satuan, status numerik, dan format tanggal lama ke model domain ERP sekaligus menjalankan rekonsiliasi stok yang **melaporkan selisih tanpa menimpa saldo ERP diam-diam**.
- Panggilan stored procedure database lama wajib memakai `CommandType.StoredProcedure` dan `SqlParameter` bertipe eksplisit (atau parameter Dapper) dengan hak akun database least privilege, serta dibungkus di dalam repository ACL.
- Di `kode/ErpLegacy.slnx`, router, ACL rekonsiliasi, dan test dijalankan sebagai model simulasi offline menggunakan `WebApplicationFactory<Program>`; pada implementasi production, hubungkan dengan paket `Yarp.ReverseProxy`, `CoreWCF`, gRPC, dan `Microsoft.Data.SqlClient` beserta metric observability dan rencana sunset tertulis.

## Referensi resmi

- [Overview of porting from .NET Framework to .NET (Microsoft Learn)](https://learn.microsoft.com/en-us/dotnet/core/porting/)
- [GitHub Copilot app modernization and legacy Upgrade Assistant status (Microsoft Learn)](https://learn.microsoft.com/en-us/dotnet/core/porting/upgrade-assistant-overview)
- [Incremental migration from ASP.NET Framework to ASP.NET Core & System.Web Adapters (Microsoft Learn)](https://learn.microsoft.com/en-us/aspnet/core/migration/inc/overview)
- [YARP: Yet Another Reverse Proxy documentation (Microsoft Learn)](https://learn.microsoft.com/en-us/aspnet/core/fundamentals/servers/yarp/yarp-overview)
- [YARP GitHub repository (dotnet/yarp)](https://github.com/dotnet/yarp)
- [CoreWCF GitHub repository (CoreWCF/CoreWCF)](https://github.com/CoreWCF/CoreWCF)
- [Overview for gRPC on .NET (Microsoft Learn)](https://learn.microsoft.com/en-us/aspnet/core/grpc/)
- [Why migrate WCF to ASP.NET Core gRPC (Microsoft Learn)](https://learn.microsoft.com/en-us/aspnet/core/grpc/migration-wcf)
- [Strangler Fig pattern (Azure Architecture Center)](https://learn.microsoft.com/en-us/azure/architecture/patterns/strangler-fig)
- [Anti-Corruption Layer pattern (Azure Architecture Center)](https://learn.microsoft.com/en-us/azure/architecture/patterns/anti-corruption-layer)
- [SqlCommand.Parameters & parameterized queries (Microsoft Learn)](https://learn.microsoft.com/en-us/dotnet/api/microsoft.data.sqlclient.sqlcommand.parameters)

## Checkpoint capstone

Terapkan konsep modul ini ke [Capstone Mini ERP Manufaktur](../../capstone-erp-manufaktur/README.md) pada Milestone **M5** (`M5-F03`, `M5-F04`, `J-12`):

- [ ] **M5-F03 · Adapter WCF & Rekonsiliasi Stok (`SBY-DC`):** Stok gudang Surabaya yang masih dikelola sistem WCF lama terhubung lewat Anti-Corruption Layer (termasuk pemetaan kode item legacy `JT-PPN-01` → `RM-JATI-PAPAN`); job rekonsiliasi mencocokkan saldo ERP vs WCF (termasuk SKU yang hanya ada di sisi WCF) dan melaporkan seluruh selisih tanpa menimpa saldo ERP diam-diam.
- [ ] **M5-F04 · Strangler Fig YARP:** Proxy YARP berdiri di depan layanan gudang sehingga rute `GetBinStock` dilayani oleh `MiniErp.Inventory.Service` (.NET 10), sementara `ConfirmTransfer` dan rute default yang belum dimigrasikan tetap diarahkan ke `Legacy.WarehouseService` (WCF / CoreWCF) tanpa mengubah client handheld simulator.
- [ ] **Keamanan Stored Procedure:** Semua pemanggilan stored procedure database lama (misalnya `PostAdjustment`) memakai `CommandType.StoredProcedure` dan `SqlParameter` bertipe eksplisit di balik repository ACL dengan prinsip least privilege.
- [ ] **Verifikasi otomatis:** Skrip `pwsh -NoProfile -File .\kode\uji.ps1` lulus dan keempat solusi di `solusi/latihan-1..4/` berhasil dijalankan dengan `dotnet run`.

---

← [47 · Integrasi layanan Indonesia](../47-integrasi-layanan-indonesia/README.md) · [Bagian VI](../README.md) · [Silabus](../../../SILABUS.md) · [49 · AI/LLM](../49-ai-llm/README.md) →
