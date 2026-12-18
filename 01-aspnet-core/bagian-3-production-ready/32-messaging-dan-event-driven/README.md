# Modul 32 · Messaging & event-driven

> **Track:** ASP.NET Core (C#) · **Bagian III:** Production-ready · **Level:** Menengah · **Estimasi:** ±8 jam
>
> **Prasyarat:** [Modul 25 · Data access 3: transaksi, concurrency & idempotency](../../bagian-2-fondasi-framework/25-data-access-transaksi-concurrency-dan-idempotency/README.md), [Modul 31 · Background jobs & scheduling](../31-background-jobs-dan-scheduling/README.md), service `rabbitmq` dari [infra](../../../infra/README.md)

Saat staf gudang **PT Jati Rekaan Furnitama** di Jepara mencatat Goods Receipt (GR) untuk pengiriman lima meter kubik papan jati, dua hal harus terjadi: stok gudang bertambah dan modul Finance membukukan jurnal persediaan otomatis (`M2-F07`). Jika pembuatan jurnal dipanggil langsung di dalam request HTTP yang sama, gangguan sementara pada modul akuntansi atau lonjakan antrean akhir bulan akan ikut menggagalkan penerimaan barang di gudang. Sebaliknya, jika aplikasi langsung mengirim pesan ke [message broker](../../../05-lampiran/glosarium.md#message-broker) tanpa mekanisme pengaman, restart broker selama beberapa detik saja cukup membuat event hilang dan neraca persediaan berselisih dengan buku besar.

Modul ini membangun fondasi arsitektur [event](../../../05-lampiran/glosarium.md#event)-driven yang tahan gangguan di ASP.NET Core 10. Anda akan memisahkan penulisan state bisnis dari pengiriman event melalui [outbox pattern](../../../05-lampiran/glosarium.md#outbox-pattern), merancang topologi exchange dan [dead-letter queue (DLQ)](../../../05-lampiran/glosarium.md#dlq) menggunakan `RabbitMQ.Client` 7.3.1, menegakkan [idempotent consumer](../../../05-lampiran/glosarium.md#idempotent-consumer) menghadapi pengiriman [at-least-once](../../../05-lampiran/glosarium.md#at-least-once), serta memisahkan simulator in-memory untuk pengujian cepat dari adapter broker nyata di jalur production.

## Tujuan pembelajaran

Setelah menyelesaikan modul ini, Anda dapat:

1. Membedakan komunikasi sinkron, [domain event](../../../05-lampiran/glosarium.md#domain-event), pola [pub-sub](../../../05-lampiran/glosarium.md#pub-sub), dan [eventual consistency](../../../05-lampiran/glosarium.md#eventual-consistency) serta menentukan batas transaksi yang tepat pada sistem ERP.
2. Menjelaskan kegagalan [dual write](../../../05-lampiran/glosarium.md#dual-write) dan menerapkan [outbox pattern](../../../05-lampiran/glosarium.md#outbox-pattern) agar event transaksi tetap tersimpan atomik meskipun message broker sedang offline.
3. Mengonfigurasi topologi RabbitMQ 7.x asinkron (exchange, durable queue, routing key, dan dead-letter exchange) menggunakan package resmi `RabbitMQ.Client`.
4. Membangun [idempotent consumer](../../../05-lampiran/glosarium.md#idempotent-consumer) yang aman terhadap duplicate delivery pada semantik [at-least-once](../../../05-lampiran/glosarium.md#at-least-once) dan mengarahkan poison message ke DLQ setelah batas percobaan gagal terlampaui.
5. Menguji alur messaging secara berlapis menggunakan simulator in-memory (`ErpOutboxBrokerService`) maupun broker RabbitMQ nyata (`RabbitMqOutboxRelay`) melalui `WebApplicationFactory`.

## Konsep

### Masalah yang diselesaikan

Pada arsitektur monolitik awal (seperti di Milestone M1 capstone), proses penerimaan barang sering ditulis secara berurutan di satu method service: simpan baris `GoodsReceipt`, perbarui saldo `InventoryBalance`, lalu panggil `AccountingService.CreateJournalAsync(...)` di dalam transaksi database yang sama. Pendekatan sinkron ini terasa praktis ketika modul masih sedikit, tetapi menimbulkan tiga masalah serius begitu sistem tumbuh di **PT Jati Rekaan Furnitama**:

1. **Temporal coupling dan kegagalan berantai.** Jika modul akuntansi sedang lambat karena proses tutup buku bulanan atau sedang di-deploy ulang, proses mencatat GR di gudang Jepara ikut tertahan atau gagal. Padahal secara bisnis, barang fisik sudah tiba di pelataran gudang dan harus segera dicatat masuk.
2. **Transaksi database yang terlalu panjang.** Menggabungkan update stok, perhitungan pajak, dan pembuatan jurnal multi-baris dalam satu transaksi SQL Server memperpanjang durasi row lock pada tabel master item dan chart of accounts, memicu deadlock saat beberapa operator gudang dan staf keuangan bekerja bersamaan.
3. **Hilangnya event saat integrasi asinkron naif.** Begitu tim mencoba memisahkan pembuatan jurnal ke worker asinkron lewat RabbitMQ atau Azure Service Bus, kesalahan paling umum adalah memanggil `SaveChangesAsync()` lalu langsung mem-publish pesan ke broker. Jika broker sedang down atau koneksi jaringan putus di antara kedua langkah tersebut, database sudah terlanjur menyimpan GR sementara event jurnal hilang selamanya.

Messaging asinkron yang dipadukan dengan outbox pattern, idempotent consumer, dan DLQ menyelesaikan ketiga masalah ini secara terstruktur. Modul gudang cukup menuntaskan transaksi GR dan mencatat niat pengiriman event di database yang sama. Tugas pengiriman ke broker dan pemrosesan jurnal oleh modul keuangan berjalan terpisah, tahan terhadap restart layanan, dan dapat diaudit ketika ada pesan bermasalah.

### Domain event, pub/sub, dan eventual consistency

Sebelum menyentuh kode broker, kita perlu membedakan **command** dan **event** secara tegas. Command adalah permintaan agar sesuatu dikerjakan (misalnya `PostGoodsReceipt`), memiliki satu tujuan spesifik, dan dapat ditolak jika melanggar aturan bisnis. Sebaliknya, **domain event** adalah fakta yang sudah terjadi di masa lampau (ditulis dalam bentuk lampau, misalnya `GoodsReceiptPosted`), tidak dapat ditolak lagi oleh penerima, dan tidak peduli siapa saja yang mendengarkannya.

Pada pola **publish-subscribe (pub/sub)**, pengirim (publisher) tidak mengirim pesan langsung ke antrean milik satu layanan tertentu, melainkan melempar event ke sebuah saluran perantara (di RabbitMQ berupa **exchange**). Setiap layanan yang berkepentingan—misalnya modul Finance untuk membuat jurnal persediaan, modul PPIC untuk memperbarui jadwal pemenuhan bahan baku, atau modul Audit untuk mencatat jejak aktivitas—mendaftarkan **queue** masing-masing dan mengikatnya ke exchange tersebut. Dengan cara ini, menambah subscriber baru di masa depan tidak memerlukan perubahan satu baris pun pada kode penerimaan barang.

Konsekuensi langsung dari pemisahan ini adalah **eventual consistency**. Setelah staf gudang menekan tombol simpan GR, stok fisik di tabel gudang langsung bertambah saat itu juga, tetapi jurnal persediaan di modul Finance mungkin baru terbentuk beberapa milidetik hingga beberapa detik kemudian setelah consumer memproses event dari broker. Di banyak proses bisnis ERP, jeda singkat ini sepenuhnya wajar karena pembukuan akuntansi tidak harus memblokir aktivitas fisik bongkar muat barang—selama sistem menjamin bahwa jurnal **pasti** akan terbentuk (atau masuk antrean error yang terpantau) tanpa hilang diam-diam.

> [!NOTE]
> Eventual consistency bukan berarti "data boleh salah". Artinya adalah state antar-modul mencapai konsistensi secara asinkron dalam batas waktu yang terukur. Untuk alur yang memang menuntut konsistensi instan dalam satu aksi pengguna—misalnya memvalidasi saldo stok mencukupi sebelum mengurangi stok—tetap gunakan transaksi lokal di dalam boundary modul yang sama, bukan dipaksa menjadi event terpisah.

### Mengapa dual write gagal dan bagaimana transactional outbox menyelesaikannya

Bayangkan Anda menulis kode penerimaan barang seperti ini: pertama simpan entity `GoodsReceipt` ke SQL Server, kedua kirim event `GoodsReceiptPosted` ke RabbitMQ. Pola ini disebut **dual write** karena satu operasi bisnis menulis ke dua sistem independen (database relasional dan message broker) yang tidak berbagi protokol transaksi terdistribusi.

Dual write memiliki dua skenario kegagalan fatal yang mustahil dihindari hanya dengan blok `try-catch`:

- **Database commit sukses, publish ke broker gagal:** Jika broker sedang restart, timeout jaringan terjadi, atau proses aplikasi mati mendadak tepat setelah `SaveChangesAsync()`, dokumen GR tercatat sah di gudang, tetapi event ke Finance tidak pernah sampai. Stok bertambah di gudang sementara nilai persediaan di neraca keuangan tertinggal.
- **Publish ke broker sukses lebih dulu, database rollback:** Jika Anda membalik urutannya—kirim pesan ke broker sebelum `SaveChangesAsync()`—lalu database menolak commit karena constraint violation atau deadlock, consumer di modul Finance sudah terlanjur membaca event palsu dan membukukan jurnal untuk GR yang sebenarnya tidak pernah ada.

**Transactional outbox pattern** menghilangkan dual write dengan cara menyatukan penulisan data bisnis dan catatan event ke dalam **satu transaksi database lokal yang sama**. Alih-alih langsung menghubungi broker saat request HTTP berjalan, handler cukup menyisipkan baris baru ke tabel (atau penyimpanan) `OutboxMessage` bersama perubahan data `GoodsReceipt`. Karena keduanya berada dalam satu transaksi ACID, keduanya pasti berhasil bersama atau gagal bersama.

```mermaid
flowchart LR
    GR["Post Goods Receipt (HTTP)"] --> TX["Transaksi Lokal: Simpan GR + OutboxMessage"]
    TX -->|"Broker Online / Pulih"| RELAY["Outbox Relay / Dispatcher"]
    RELAY -->|"Publish (At-Least-Once)"| BRK["RabbitMQ (erp.events -> erp.gr.journal)"]
    BRK --> CON["Idempotent Consumer (ProcessedEvents)"]
    CON -->|"Sukses"| JRN["Buat Jurnal Persediaan 1x"]
    CON -->|"Gagal hingga batas retry"| DLQ["Dead-Letter Queue (erp.gr.journal.dlq)"]
```

Setelah transaksi lokal selesai, sebuah komponen terpisah—**outbox relay** (atau background dispatcher)—membaca baris `OutboxMessage` yang belum berstatus `Published`, mengirimkannya ke message broker, lalu menandai baris tersebut sudah terkirim. Apabila broker sedang mati saat GR dicatat, transaksi gudang tetap sukses; baris `OutboxMessage` tetap menunggu dengan aman di penyimpanan hingga broker kembali hidup dan relay melanjutkan pengiriman.

Dari sudut pandang arsitektur, ada dua cara mengimplementasikan relay outbox di sistem production:

1. **Polling publisher (dipakai di modul ini):** Background worker secara berkala (atau dipicu sinyal) menanyakan baris outbox yang belum terkirim, mem-publish ke broker, lalu memperbarui statusnya. Cara ini sederhana, tidak membutuhkan tool infrastruktur tambahan, dan mudah diuji di .NET. Kekurangannya adalah adanya sedikit latensi sesuai interval polling dan beban baca periodik ke tabel outbox.
2. **Transaction log tailing / CDC (Change Data Capture):** Tool eksternal seperti Debezium membaca transaction log database dan meneruskannya ke broker (umumnya Kafka) tanpa membebani aplikasi dengan query polling. Pendekatan ini menawarkan latensi sangat rendah dan throughput tinggi, tetapi menambah kompleksitas operasional karena Anda harus mengelola pipeline CDC tersendiri.

### Topologi RabbitMQ 7.x: exchange, queue, dan dead-letter exchange (DLX)

Pada RabbitMQ (menggunakan protokol AMQP 0-9-1), producer tidak pernah mengirim pesan langsung ke queue. Producer selalu mengirim pesan ke **exchange** beserta sebuah **routing key**, lalu broker menyalurkan salinan pesan tersebut ke satu atau lebih **queue** yang memiliki **binding** yang cocok. Pemisahan ini memberi fleksibilitas routing yang tinggi tanpa mengubah kode pengirim.

Pada `RabbitMqOutboxRelay.cs` di folder `kode/`, topologi untuk event Goods Receipt **PT Jati Rekaan Furnitama** dirancang secara eksplisit dengan karakteristik tahan gangguan:

- **Exchange utama (`erp.events`):** Bertipe `ExchangeType.Topic` dan disetel `durable: true`. Tipe topic memungkinkan routing key terstruktur seperti `gr.posted`, sehingga consumer lain di masa depan bisa berlangganan pola `gr.*` tanpa mengganggu consumer jurnal.
- **Queue utama (`erp.gr.journal`):** Disetel `durable: true` agar definisi antrean tidak hilang saat container RabbitMQ restart. Queue ini diikat ke `erp.events` dengan routing key `gr.posted`, dan dilengkapi argumen `x-dead-letter-exchange = "erp.dlx"` serta `x-dead-letter-routing-key = "gr.dead"`.
- **Dead-Letter Exchange (`erp.dlx`) & Dead-Letter Queue (`erp.gr.journal.dlq`):** Bertipe `ExchangeType.Direct` dan `durable: true`. Setiap kali consumer menolak pesan tanpa mengembalikannya ke antrean utama (`BasicNackAsync` dengan `requeue: false`), RabbitMQ secara otomatis merutekan pesan tersebut ke `erp.dlx` yang meneruskannya ke `erp.gr.journal.dlq`.

Selain deklarasi topologi yang `durable: true`, pesan itu sendiri juga harus ditandai persisten (`DeliveryModes.Persistent`) saat dipanggil lewat `BasicPublishAsync`. Tanpa properti ini, RabbitMQ hanya menyimpan pesan di memori RAM untuk mengejar kecepatan, yang berarti pesan yang belum sempat dikonsumsi akan lenyap jika broker mengalami crash atau restart paksa.

Perhatikan juga bahwa `RabbitMQ.Client` versi **7.x** (di modul ini memakai `7.3.1`) membawa perubahan API besar dibandingkan versi 6.x: seluruh operasi I/O jaringan kini bersifat **asinkron penuh** (`CreateConnectionAsync`, `CreateChannelAsync`, `ExchangeDeclareAsync`, `BasicPublishAsync`, `BasicGetAsync`, `BasicAckAsync`, `BasicNackAsync`), dan tipe `IModel` diganti menjadi `IChannel`. Menggunakan API asinkron ini mencegah thread pool starvation ketika aplikasi ASP.NET Core mem-publish ribuan pesan secara bersamaan.

```csharp
// File: src/Belajar.MessagingApi/RabbitMqOutboxRelay.cs
    public async Task EnsureTopologyAsync(bool purgeForTest = false, CancellationToken ct = default)
    {
        await _channel.ExchangeDeclareAsync(EventsExchange, ExchangeType.Topic, durable: true, autoDelete: false, cancellationToken: ct);
        await _channel.ExchangeDeclareAsync(DeadLetterExchange, ExchangeType.Direct, durable: true, autoDelete: false, cancellationToken: ct);

        await _channel.QueueDeclareAsync(DeadLetterQueue, durable: true, exclusive: false, autoDelete: false, cancellationToken: ct);
        await _channel.QueueBindAsync(DeadLetterQueue, DeadLetterExchange, DeadLetterRoutingKey, cancellationToken: ct);

        var args = new Dictionary<string, object?>
        {
            ["x-dead-letter-exchange"] = DeadLetterExchange,
            ["x-dead-letter-routing-key"] = DeadLetterRoutingKey,
        };
        await _channel.QueueDeclareAsync(MainQueue, durable: true, exclusive: false, autoDelete: false, arguments: args, cancellationToken: ct);
        await _channel.QueueBindAsync(MainQueue, EventsExchange, RoutingKey, cancellationToken: ct);
```

### At-least-once delivery, idempotent consumer, dan batas retry DLQ

Dalam sistem terdistribusi, jaringan selalu bisa putus pada saat yang paling tidak tepat. Ketika outbox relay mengirim pesan ke RabbitMQ, broker menerimanya, tetapi koneksi putus sebelum konfirmasi diterima relay, maka relay akan menganggap pengiriman gagal dan mengirim ulang pesan yang sama saat percobaan berikutnya. Begitu pula di sisi consumer: jika consumer selesai membuat jurnal di database tetapi prosesnya mati sebelum mengirim [ack](../../../05-lampiran/glosarium.md#ack) (`BasicAckAsync`) ke RabbitMQ, broker akan mengirimkan ulang pesan tersebut ke consumer lain.

Karena itulah sebagian besar message broker—termasuk RabbitMQ dan Azure Service Bus—secara default memberikan jaminan **at-least-once delivery**: pesan dijamin sampai minimal satu kali, tetapi **bisa sampai lebih dari satu kali**. Mengandalkan mekanisme "exactly-once" murni lintas dua sistem independen (broker dan SQL Server) umumnya mahal atau tidak tersedia. Solusi yang praktis dan kokoh adalah merancang **idempotent consumer**.

Consumer yang idempoten menghasilkan efek bisnis yang sama persis baik pesan diterima 1 kali, 2 kali, maupun 10 kali. Syarat utamanya adalah setiap event membawa identitas unik yang stabil sejak dibuat di pengirim (`EventId`). Ketika consumer menerima pesan, ia memeriksa apakah `EventId` tersebut sudah pernah diproses:

- Jika **belum ada**, consumer menjalankan logika bisnis (membuat jurnal persediaan) dan mencatat `EventId` ke penyimpanan `ProcessedEvents` (di database production, tabel ini diberi `UNIQUE` constraint pada `EventId` dan ditulis dalam transaksi yang sama dengan jurnal).
- Jika **sudah ada**, consumer tidak membuat jurnal baru, melainkan langsung mengirim `BasicAckAsync` agar pesan dikeluarkan dari antrean.

Masalah kedua yang sering muncul di antrean adalah **poison message**—pesan yang selalu gagal diproses setiap kali dicoba, misalnya karena format payload korup, referensi akun akuntansi tidak valid, atau bug deserialisasi. Jika consumer selalu mengembalikan pesan gagal ke antrean utama (`requeue: true`) tanpa batas, pesan rusak tersebut akan diputar terus-menerus tanpa henti, menghabiskan CPU, memenuhi log error, dan memblokir pesan-pesan sehat di belakangnya (head-of-line blocking).

Untuk mencegah kemacetan ini, kita membatasi jumlah percobaan ulang (di modul dan capstone `M2`, batasnya adalah **5 kali gagal**). Ketika percobaan gagal mencapai batas tersebut, pesan dipindahkan ke **Dead-Letter Queue (DLQ)** melalui `BasicNackAsync(..., requeue: false)` atau pencatatan eksplisit di layer aplikasi. Pesan di DLQ tetap aman tersimpan sehingga engineer dapat menginspeksi payload-nya, memperbaiki bug atau data master yang kurang, lalu melakukan replay secara terkontrol.

### Simulasi offline in-memory vs adapter broker nyata, serta pilihan library & lisensi

Saat mempelajari dan menguji proyek di `kode/`, Anda akan menemui dua kelas inti yang memiliki peran sangat berbeda:

1. **`ErpOutboxBrokerService` (Offline In-Memory Simulator):** Kelas ini menyimpan outbox (`ConcurrentDictionary`), daftar `ProcessedEvents`, simulasi daftar `PoisonEvents`, jurnal, dan DLQ sepenuhnya di memori RAM proses .NET. Tujuannya adalah memungkinkan Anda dan pipeline CI menjalankan pengujian alur lengkap—mulai dari broker mati (`BrokerOnline = false`), penyimpanan outbox, pemulihan broker, simulasi pengiriman ganda (`simulateDuplicate: true`), hingga pemindahan poison message ke DLQ—secara deterministik dalam hitungan milidetik tanpa bergantung pada container Docker.
2. **`RabbitMqOutboxRelay` (Adapter Broker RabbitMQ 7.x Nyata):** Kelas ini berbicara langsung melalui TCP/AMQP ke instance RabbitMQ sungguhan, mendeklarasikan exchange dan DLQ, mengirim pesan dengan `BasicPublishAsync`, serta mengonsumsi pesan dengan manual acknowledgement (`autoAck: false`). Kelas ini diuji oleh `RabbitMqIntegrationTests` ketika environment variable `RABBITMQ_URL` tersedia.

Memisahkan kontrak bisnis dari detail transport seperti ini juga krusial saat memilih library messaging di ekosistem .NET. Di proyek nyata, tim sering mempertimbangkan abstraksi tingkat tinggi seperti **MassTransit** atau **Wolverine**, atau langsung memakai SDK resmi seperti `RabbitMQ.Client` dan `Azure.Messaging.ServiceBus`.

> [!IMPORTANT]
> **Di production:** Periksa status lisensi setiap library messaging sebelum memasukkannya ke dependency proyek komersial. Mulai **MassTransit v9**, MassTransit beralih ke model lisensi komersial untuk penggunaan komersial, sehingga di jalur utama materi ini kita memakai SDK resmi open-source **`RabbitMQ.Client`** (dual-licensed Apache 2.0 / MPL 2.0) untuk broker lokal dan `Azure.Messaging.ServiceBus` (MIT) untuk cloud Azure. Alternatif open-source lain yang tetap berlisensi MIT adalah **Wolverine**, namun menulis adapter tipis di atas SDK resmi membuat Anda memahami mekanisme ack, nack, prefetch, dan DLX tanpa bergantung pada "sihir" framework.

## Praktik

Pada bagian ini kita menelusuri proyek `ErpMessaging.slnx` di folder `kode/` langkah demi langkah, mulai dari konfigurasi project hingga pengujian offline maupun live RabbitMQ.

### Langkah 1 · Memahami struktur project dan dependency

Struktur folder `kode/` memisahkan Web API (`Belajar.MessagingApi`) dan project pengujian (`Belajar.MessagingApi.Tests`) di dalam satu solution `ErpMessaging.slnx`. Project utama mengaktifkan `<Nullable>enable</Nullable>` serta `<TreatWarningsAsErrors>true</TreatWarningsAsErrors>` sesuai standar capstone, dan hanya memasang satu package eksternal yang di-pin eksplisit ke versi `7.3.1`:

```xml
<!-- File: src/Belajar.MessagingApi/Belajar.MessagingApi.csproj -->
<Project Sdk="Microsoft.NET.Sdk.Web">
  <PropertyGroup>
    <TargetFramework>net10.0</TargetFramework>
    <ImplicitUsings>enable</ImplicitUsings>
    <Nullable>enable</Nullable>
    <TreatWarningsAsErrors>true</TreatWarningsAsErrors>
  </PropertyGroup>
  <ItemGroup>
    <PackageReference Include="RabbitMQ.Client" Version="7.3.1" />
  </ItemGroup>
</Project>
```

Project test menggunakan `Microsoft.AspNetCore.Mvc.Testing` (`10.0.15`) dan `xunit` (`2.9.3`) untuk menjalankan integration test HTTP tanpa perlu membuka port jaringan eksternal saat pengujian in-memory.

### Langkah 2 · Menelusuri simulator outbox dan idempotent consumer in-memory

Buka `ErpOutboxBrokerService.cs`. Record `OutboxMessage` merepresentasikan struktur pesan minimal yang menyimpan `EventId`, `GrNumber`, nilai transaksi `Value` bertipe `decimal` (bukan `double` atau `float`), dan flag `Published`.

Perhatikan alur method `PostGoodsReceiptWithOutbox` dan `DispatchPending`:

```csharp
// File: src/Belajar.MessagingApi/ErpOutboxBrokerService.cs
using System.Collections.Concurrent;

namespace Belajar.MessagingApi;

public sealed record OutboxMessage(string EventId, string GrNumber, decimal Value, bool Published);

/// <summary>
/// Offline in-memory simulator untuk unit/E2E test tanpa broker RabbitMQ.
/// Untuk integrasi RabbitMQ nyata, gunakan <see cref="RabbitMqOutboxRelay"/>.
/// </summary>
public sealed class ErpOutboxBrokerService
{
    private readonly ConcurrentDictionary<string, OutboxMessage> _outbox = new();
    private readonly ConcurrentDictionary<string, bool> _processedEvents = new();
    private readonly ConcurrentDictionary<string, bool> _poisonEvents = new();
    private readonly List<OutboxMessage> _journals = [];
    private readonly List<OutboxMessage> _dlq = [];
    private readonly object _sync = new();

    public bool BrokerOnline { get; set; } = true;

    public OutboxMessage PostGoodsReceiptWithOutbox(string eventId, string grNumber, decimal value)
    {
        var msg = new OutboxMessage(eventId, grNumber, value, false);
        _outbox[eventId] = msg;
        if (BrokerOnline)
        {
            DispatchPending(simulateDuplicate: false);
        }
        return _outbox[eventId];
    }

    public int DispatchPending(bool simulateDuplicate)
    {
        if (!BrokerOnline) return 0;

        int dispatched = 0;
        foreach (var kvp in _outbox)
        {
            OutboxMessage msg = kvp.Value;
            if (msg.Published) continue;

            ConsumeIdempotent(msg);
            if (simulateDuplicate) ConsumeIdempotent(msg);

            _outbox[msg.EventId] = msg with { Published = true };
            dispatched++;
        }
        return dispatched;
    }

    private void ConsumeIdempotent(OutboxMessage msg)
    {
        lock (_sync)
        {
            if (_processedEvents.ContainsKey(msg.EventId)) return;

            if (_poisonEvents.ContainsKey(msg.EventId))
            {
                for (int attempt = 1; attempt <= 5; attempt++)
                {
                    if (attempt == 5)
                    {
                        _dlq.Add(msg);
                        return;
                    }
                }
            }

            _processedEvents[msg.EventId] = true;
            _journals.Add(msg);
        }
    }

    public void MarkPoison(string eventId) => _poisonEvents[eventId] = true;
    public int JournalCount { get { lock (_sync) return _journals.Count; } }
    public int DlqCount { get { lock (_sync) return _dlq.Count; } }
}
```

Ketika `BrokerOnline` bernilai `false`, `PostGoodsReceiptWithOutbox` tetap menyimpan `OutboxMessage` dengan `Published = false` dan langsung mengembalikan hasilnya. Tidak ada exception yang dilempar ke pemanggil. Begitu broker kembali online dan `DispatchPending(simulateDuplicate: true)` dipanggil, simulator memanggil `ConsumeIdempotent(msg)` dua kali untuk menguji skenario duplicate delivery: panggilan pertama mencatat `EventId` ke `_processedEvents` dan menambah `_journals`, sedangkan panggilan kedua langsung berhenti di guard `if (_processedEvents.ContainsKey(msg.EventId)) return;`. Sementara itu, event yang ditandai poison melewati 5 percobaan dan berakhir di `_dlq` tanpa pernah masuk ke `_journals`.

### Langkah 3 · Menelusuri adapter RabbitMQ 7.x asinkron (`RabbitMqOutboxRelay`)

Sekarang lihat bagaimana konsep yang sama diterjemahkan ke broker RabbitMQ nyata di `RabbitMqOutboxRelay.cs`. Kelas ini mengimplementasikan `IAsyncDisposable` agar koneksi (`IConnection`) dan channel (`IChannel`) AMQP ditutup dengan rapi setelah digunakan.

Pada `PublishAsync`, pesan diserialisasi menjadi UTF-8 JSON dan dikirim dengan `BasicProperties` yang menyertakan `MessageId = msg.EventId`, `ContentType = "application/json"`, serta `DeliveryMode = DeliveryModes.Persistent`. Di sisi konsumsi (`ConsumeNextAsync`), relay mengambil pesan dengan `autoAck: false`:

```csharp
// File: src/Belajar.MessagingApi/RabbitMqOutboxRelay.cs
    public async Task<RabbitMqConsumeOutcome> ConsumeNextAsync(
        ISet<string> processedIds,
        ISet<string> poisonIds,
        CancellationToken ct = default)
    {
        BasicGetResult? result = await _channel.BasicGetAsync(MainQueue, autoAck: false, cancellationToken: ct);
        if (result is null)
        {
            return RabbitMqConsumeOutcome.Empty;
        }

        OutboxMessage? msg = JsonSerializer.Deserialize<OutboxMessage>(result.Body.Span);
        string eventId = msg?.EventId ?? result.BasicProperties.MessageId ?? string.Empty;

        if (poisonIds.Contains(eventId))
        {
            await _channel.BasicNackAsync(result.DeliveryTag, multiple: false, requeue: false, cancellationToken: ct);
            return RabbitMqConsumeOutcome.DeadLettered;
        }

        if (!processedIds.Add(eventId))
        {
            await _channel.BasicAckAsync(result.DeliveryTag, multiple: false, cancellationToken: ct);
            return RabbitMqConsumeOutcome.DuplicateSkipped;
        }

        await _channel.BasicAckAsync(result.DeliveryTag, multiple: false, cancellationToken: ct);
        return RabbitMqConsumeOutcome.Processed;
    }
```

Perhatikan tiga cabang keputusan pada `ConsumeNextAsync`:
1. Jika pesan termasuk poison (`poisonIds.Contains(eventId)`), consumer memanggil `BasicNackAsync` dengan `requeue: false`. Karena queue `erp.gr.journal` sudah dikonfigurasi dengan `x-dead-letter-exchange = "erp.dlx"`, RabbitMQ otomatis memindahkan pesan ke `erp.gr.journal.dlq` tanpa kode tambahan di consumer.
2. Jika `processedIds.Add(eventId)` mengembalikan `false` (artinya `EventId` sudah pernah diproses), consumer tetap memanggil `BasicAckAsync` agar pesan duplikat itu dibuang dari antrean dan tidak dikirim ulang terus-menerus, lalu mengembalikan `DuplicateSkipped`.
3. Jika `EventId` baru dan valid, consumer mengakui pesan lewat `BasicAckAsync` dan mengembalikan `Processed`.

### Langkah 4 · Mengekspos endpoint HTTP di `Program.cs`

`Program.cs` mendaftarkan `ErpOutboxBrokerService` sebagai singleton dan menyediakan empat endpoint minimal API untuk menyimulasikan status broker, mencatat GR ke outbox, memicu dispatch manual (dengan opsi simulasi duplikat), dan membaca statistik jurnal serta DLQ:

```csharp
// File: src/Belajar.MessagingApi/Program.cs
using Belajar.MessagingApi;

var builder = WebApplication.CreateBuilder(args);
builder.Services.AddSingleton<ErpOutboxBrokerService>();

var app = builder.Build();

app.MapPost("/api/v1/broker/status", (bool online, ErpOutboxBrokerService svc) =>
{
    svc.BrokerOnline = online;
    return Results.Ok(new { online = svc.BrokerOnline });
});

app.MapPost("/api/v1/gr/post-outbox", (PostGrEventRequest req, ErpOutboxBrokerService svc) =>
    Results.Ok(svc.PostGoodsReceiptWithOutbox(req.EventId, req.GrNumber, req.Value)));

app.MapPost("/api/v1/outbox/dispatch", (bool duplicate, ErpOutboxBrokerService svc) =>
    Results.Ok(new { dispatched = svc.DispatchPending(duplicate) }));

app.MapGet("/api/v1/messaging/stats", (ErpOutboxBrokerService svc) =>
    Results.Ok(new { journalCount = svc.JournalCount, dlqCount = svc.DlqCount }));

app.Run();

public sealed record PostGrEventRequest(string EventId, string GrNumber, decimal Value);
public partial class Program;
```

Deklarasi `public partial class Program;` di baris terakhir diperlukan agar `WebApplicationFactory<Program>` di project test dapat mem-boot aplikasi ASP.NET Core secara in-memory.

### Langkah 5 · Memverifikasi alur melalui integration test

`MessagingIntegrationTests.cs` menguji skenario lengkap dari sisi HTTP client: mematikan broker, mencatat GR senilai Rp43.000.000 (`ev-gr-001`), memastikan jurnal belum terbuat, menghidupkan kembali broker lalu melakukan dispatch dengan `duplicate=true`, memverifikasi `JournalCount == 1`, dan terakhir mengirim poison event yang berakhir di `DlqCount == 1`.

Sementara itu, `RabbitMqIntegrationTests.cs` memverifikasi perilaku identik terhadap broker RabbitMQ sungguhan apabila environment variable `RABBITMQ_URL` diisi (atau mewajibkannya jika `CI_REQUIRE_RABBITMQ=true`):

```csharp
// File: tests/Belajar.MessagingApi.Tests/RabbitMqIntegrationTests.cs
        await using RabbitMqOutboxRelay relay = await RabbitMqOutboxRelay.ConnectAsync(amqpUrl);
        await relay.EnsureTopologyAsync(purgeForTest: true);

        var processed = new HashSet<string>(StringComparer.Ordinal);
        var poison = new HashSet<string>(StringComparer.Ordinal) { "ev-rmq-poison" };

        var validMsg = new OutboxMessage("ev-rmq-001", "GR/JRF/2026/06/00101", 12_500_000m, true);
        await relay.PublishAsync(validMsg);
        await relay.PublishAsync(validMsg);

        RabbitMqConsumeOutcome first = await WaitForNonEmptyAsync(() => relay.ConsumeNextAsync(processed, poison));
        RabbitMqConsumeOutcome second = await WaitForNonEmptyAsync(() => relay.ConsumeNextAsync(processed, poison));

        Assert.Equal(RabbitMqConsumeOutcome.Processed, first);
        Assert.Equal(RabbitMqConsumeOutcome.DuplicateSkipped, second);
        Assert.Single(processed);
```

### Menjalankan dan menguji

Dari root modul (`01-aspnet-core/bagian-3-production-ready/32-messaging-dan-event-driven/`), jalankan test suite dengan PowerShell:

```powershell
dotnet test kode\ErpMessaging.slnx
```

Atau jalankan script verifikasi `uji.ps1` yang sudah disiapkan:

```powershell
pwsh -NoProfile -File .\kode\uji.ps1
```

Hasil yang diharapkan (tanpa RabbitMQ aktif, `RabbitMqIntegrationTests` otomatis melewati pengujian broker live dan melaporkan 2 test lulus):

```text
Passed!  - Failed:     0, Passed:     2, Skipped:     0, Total:     2, Duration: 748 ms - Belajar.MessagingApi.Tests.dll (net10.0)
```

Jika Anda ingin menjalankan `RabbitMqIntegrationTests` terhadap container RabbitMQ lokal dari folder [infra](../../../infra/README.md), nyalakan service `rabbitmq` terlebih dahulu lalu setel `RABBITMQ_URL` sebelum menjalankan `dotnet test`:

```powershell
$env:RABBITMQ_URL = "amqp://guest:guest@localhost:5672/"
$env:CI_REQUIRE_RABBITMQ = "true"
dotnet test kode\ErpMessaging.slnx
```

## Konvensi & best practice production

Saat membawa pola messaging ini ke aplikasi ERP nyata (termasuk milestone M2 capstone), tim engineering profesional menerapkan beberapa konvensi berikut agar sistem tetap mudah dirawat dan diaudit saat terjadi insiden:

- **Sertakan kontrak event yang terversi dan lengkap (`EventEnvelope`).** Jangan hanya mengirim ID dokumen mentah. Sertakan metadata standar pada setiap envelope: `EventId` (GUID unik untuk idempotency), `EventType` atau versi (`GoodsReceiptPostedV1`), `CompanyCode` (penting untuk multi-company seperti PT Jati Rekaan Furnitama dan CV Rotan Rekaan), `OccurredAtUtc` dalam format UTC, serta `CorrelationId` untuk melacak alur request HTTP hingga ke log consumer.
- **Jadwalkan pembersihan (housekeeping) tabel outbox dan inbox.** Tabel `OutboxMessage` dan `ProcessedEvents` akan tumbuh terus seiring volume transaksi. Buat background job (seperti di Modul 31) yang menghapus baris `OutboxMessage` berstatus `Published` yang berumur lebih dari 7–30 hari secara bertahap (batch delete) agar indeks tabel tetap ramping tanpa mengunci database. Untuk `ProcessedEvents`, simpan retensi yang lebih panjang daripada rentang waktu replay maksimal broker Anda.
- **Gunakan database transaction yang sama untuk bisnis dan `ProcessedEvents` di consumer.** Di contoh in-memory, kita memakai `HashSet<string>` atau `ConcurrentDictionary`. Di production dengan SQL Server, consumer jurnal harus membuka transaksi database, menyisipkan `EventId` ke tabel `ProcessedEvents` (yang memiliki `PRIMARY KEY` atau `UNIQUE INDEX`), membuat entri jurnal, lalu `CommitAsync()`. Jika terjadi pengiriman ganda bersamaan dari dua worker, database otomatis menolak sisipan kedua dengan unique constraint violation (SQL Server error `2601` atau `2627`), sehingga jurnal ganda mustahil terjadi.
- **Pisahkan DLQ per antrean dan pantau metrik kedalaman antrean.** Jangan menggabungkan semua pesan gagal dari seluruh modul ke satu DLQ raksasa. Dengan topologi terpisah (`erp.gr.journal.dlq`, `erp.invoice.tax.dlq`, dan seterusnya), tim operasional segera tahu domain mana yang bermasalah dan bisa melakukan replay secara selektif setelah perbaikan dirilis.
- **Selalu gunakan `decimal` untuk nilai moneter di payload JSON.** Nilai seperti `43_000_000m` harus diserialisasi sebagai angka desimal atau string numerik presisi tinggi dan dibaca kembali ke `decimal` agar tidak terjadi selisih pembulatan sen akibat tipe `double` saat membentuk jurnal akuntansi.

> [!IMPORTANT]
> **Di production:** Jangan pernah memakai `autoAck: true` pada antrean utama di RabbitMQ atau mode `ReceiveAndDelete` di Azure Service Bus. Dengan `autoAck: true`, broker langsung menghapus pesan begitu paket TCP dikirim ke consumer. Jika aplikasi consumer crash satu milidetik kemudian sebelum selesai menyimpan jurnal ke SQL Server, pesan tersebut hilang permanen tanpa jejak di antrean maupun DLQ. Selalu gunakan manual acknowledgement (`autoAck: false`) dan kirim `BasicAckAsync` hanya setelah transaksi database consumer berhasil di-commit.

## Kesalahan umum (anti-pattern)

### 1. Mem-publish event ke broker sebelum `SaveChangesAsync()` atau di luar mekanisme outbox

```csharp
// File: src/Belajar.MessagingApi/Program.cs (salah — contoh ilustrasi anti-pattern dual write)
await broker.PublishAsync(new OutboxMessage("ev-001", "GR/JRF/2026/06/00001", 43_000_000m, true));
await dbContext.SaveChangesAsync(); // Jika baris ini gagal rollback, event palsu sudah terlanjur dikirim!
```

Akibatnya: Modul Finance menerima event `GoodsReceiptPosted` dan membukukan jurnal persediaan, padahal data penerimaan barang di gudang batal tersimpan akibat error validasi atau deadlock SQL Server. Sebaliknya, jika `PublishAsync` ditaruh *setelah* `SaveChangesAsync()` tanpa outbox, kegagalan jaringan ke broker membuat event hilang permanen meski GR sudah sah tercatat.

```csharp
// File: src/Belajar.MessagingApi/ErpOutboxBrokerService.cs (benar — simpan outbox atomik lebih dulu)
var msg = new OutboxMessage(eventId, grNumber, value, false);
_outbox[eventId] = msg; // Di production: disimpan dalam transaksi DbContext yang sama dengan GR
if (BrokerOnline)
{
    DispatchPending(simulateDuplicate: false);
}
```

### 2. Consumer tidak mengecek `EventId` pada pengiriman at-least-once

```csharp
// File: src/Belajar.MessagingApi/ErpOutboxBrokerService.cs (salah — tanpa pengecekan idempotency)
private void ConsumeUnsafe(OutboxMessage msg)
{
    _journals.Add(msg); // Setiap redelivery akan menambah jurnal baru!
}
```

Akibatnya: Pada kondisi jaringan tidak stabil atau restart worker sebelum `BasicAckAsync` terkirim, RabbitMQ mengirimkan ulang pesan yang sama. Tanpa pengecekan `EventId`, satu dokumen Goods Receipt senilai Rp43.000.000 akan membukukan dua atau tiga jurnal persediaan ganda, merusak laporan neraca perusahaan.

```csharp
// File: src/Belajar.MessagingApi/RabbitMqOutboxRelay.cs (benar — cek dan akui duplikat secara aman)
if (!processedIds.Add(eventId))
{
    await _channel.BasicAckAsync(result.DeliveryTag, multiple: false, cancellationToken: ct);
    return RabbitMqConsumeOutcome.DuplicateSkipped;
}
```

### 3. Mengembalikan pesan gagal ke antrean utama (`requeue: true`) tanpa batas retry

```csharp
// File: src/Belajar.MessagingApi/RabbitMqOutboxRelay.cs (salah — infinite requeue loop)
if (poisonIds.Contains(eventId))
{
    await _channel.BasicNackAsync(result.DeliveryTag, multiple: false, requeue: true, cancellationToken: ct);
    return RabbitMqConsumeOutcome.DeadLettered;
}
```

Akibatnya: RabbitMQ segera mendorong kembali pesan rusak yang sama ke bagian depan antrean utama. Consumer akan mengambil, gagal, dan me-requeue pesan itu ribuan kali per detik (infinite retry storm), membuat log membengkak, CPU melonjak, dan pesan GR lain yang sehat di antrean ikut melambat.

```csharp
// File: src/Belajar.MessagingApi/RabbitMqOutboxRelay.cs (benar — requeue: false agar masuk DLX/DLQ)
if (poisonIds.Contains(eventId))
{
    await _channel.BasicNackAsync(result.DeliveryTag, multiple: false, requeue: false, cancellationToken: ct);
    return RabbitMqConsumeOutcome.DeadLettered;
}
```

> [!WARNING]
> **Jebakan:** Mengatur `requeue: false` pada `BasicNackAsync` tanpa mendeklarasikan argumen `x-dead-letter-exchange` saat membuat queue utama (`QueueDeclareAsync`) akan membuat RabbitMQ **membuang pesan tersebut secara diam-diam** (discard), bukan menyimpannya ke DLQ. Pastikan topologi DLX dan binding DLQ selalu dibuat sebelum pesan pertama masuk.

### 4. Menggunakan antrean dan properti non-durable untuk event finansial

```csharp
// File: src/Belajar.MessagingApi/RabbitMqOutboxRelay.cs (salah — non-durable queue & transient message)
await _channel.QueueDeclareAsync(MainQueue, durable: false, exclusive: false, autoDelete: false);
var props = new BasicProperties { MessageId = msg.EventId, DeliveryMode = DeliveryModes.Transient };
```

Akibatnya: Saat container atau server RabbitMQ di-restart untuk pemeliharaan rutin, seluruh queue non-durable beserta pesan di dalamnya terhapus dari broker. Dokumen outbox yang sudah terlanjur ditandai `Published = true` tidak akan dikirim ulang, sehingga jurnal otomatis hilang.

```csharp
// File: src/Belajar.MessagingApi/RabbitMqOutboxRelay.cs (benar — durable queue & persistent delivery)
await _channel.QueueDeclareAsync(MainQueue, durable: true, exclusive: false, autoDelete: false, arguments: args, cancellationToken: ct);
var props = new BasicProperties
{
    MessageId = msg.EventId,
    ContentType = "application/json",
    DeliveryMode = DeliveryModes.Persistent,
};
```

## Di dunia nyata

Di lingkungan manufaktur seperti **PT Jati Rekaan Furnitama**, aktivitas penerimaan bahan baku di pabrik Jepara dan gudang distribusi Surabaya berlangsung paralel sejak pagi hari, sementara tim Finance sering melakukan penarikan laporan dan penyesuaian jurnal di jam-jam sibuk akhir pekan atau tutup buku. Dengan memisahkan pencatatan Goods Receipt dari pembentukan jurnal akuntansi melalui outbox pattern dan RabbitMQ, staf gudang tetap bisa men-scan kedatangan papan jati dan hardware meskipun modul akuntansi sedang mengalami lonjakan beban atau sedang menjalani deployment perbaikan bug.

Pada skala operasional capstone (`NFR-05`), target throughput consumer jurnal adalah minimal 200 pesan per detik dan mampu mengosongkan lonjakan 10.000 pesan dalam waktu kurang dari satu menit. Pola asinkron `RabbitMQ.Client` 7.x memungkinkan consumer memproses batch pesan secara paralel (dengan mengatur `BasicQosAsync` prefetch count secara terukur) sambil tetap menjaga integritas pembukuan lewat `UNIQUE` constraint pada `ProcessedEvents`. Ketika terjadi insiden langka—misalnya ada kode supplier atau akun perkiraan yang belum terdaftar sehingga sebuah event GR gagal diproses 5 kali—pesan itu terisolasi rapi di `erp.gr.journal.dlq` tanpa menghentikan ratusan pengiriman barang lainnya.

Untuk kebutuhan deployment ke cloud (seperti Azure Container Apps pada Milestone M4), abstraksi relay yang kita bangun memudahkan pergantian transport dari RabbitMQ lokal ke Azure Service Bus. Konsep intinya tetap sama persis: outbox di SQL Server menjamin event tidak pernah hilang sebelum terkirim, consumer yang idempoten menjamin jurnal tidak pernah ganda, dan DLQ bawaan broker menampung pesan bermasalah untuk investigasi manusia.

## Latihan

Kerjakan empat latihan berjenjang berikut untuk menguji pemahaman Anda. Setiap latihan memiliki project solusi minimal yang dapat dijalankan langsung dengan `dotnet run` di folder `solusi/`.

1. **[Dasar] `OutboxDispatcher` (`solusi/latihan-1/`)**
   Implementasikan fungsi `Dispatch(bool brokerOnline)` yang hanya mengirim pesan berstatus belum terkirim (`false`), menandainya menjadi terkirim (`true`) saat broker online, dan mengembalikan `0` saat broker offline tanpa mengubah status pesan.
   - *Kriteria selesai:* Menjalankan `dotnet run .\OutboxDispatcher.cs` di dalam `solusi/latihan-1/` mencetak `LULUS OutboxDispatcher` tanpa exception.

2. **[Menengah] `IdempotentJournalConsumer` (`solusi/latihan-2/`)**
   Bangun handler `HandleGrPosted(string eventId)` menggunakan `HashSet<string>` agar pemanggilan berulang dengan `eventId` yang sama (`ev-gr-10`) hanya menambah jumlah jurnal tepat satu kali.
   - *Kriteria selesai:* Menjalankan `dotnet run .\IdempotentJournalConsumer.cs` di dalam `solusi/latihan-2/` mencetak `LULUS IdempotentJournalConsumer` dengan nilai `journalCount == 1`.

3. **[Menengah] `FiveRetryDeadLetter` (`solusi/latihan-3/`)**
   Buat fungsi `RouteFailure(string id, int failCount)` yang mengembalikan `"RETRY"` untuk kegagalan ke-1 hingga ke-4, dan memindahkan `id` ke daftar `dlq` serta mengembalikan `"DLQ"` tepat pada kegagalan ke-5.
   - *Kriteria selesai:* Menjalankan `dotnet run .\FiveRetryDeadLetter.cs` di dalam `solusi/latihan-3/` mencetak `LULUS FiveRetryDeadLetter` dengan `dlq.Count == 1`.

4. **[Tantangan] `EventEnvelopeValidator` (`solusi/latihan-4/`)**
   Implementasikan fungsi `IsEnvelopeValid(string? eventId, string? companyCode, DateTimeOffset? occurredAt)` untuk memvalidasi kelengkapan metadata wajib envelope event sebelum diproses oleh consumer.
   - *Kriteria selesai:* Menjalankan `dotnet run .\EventEnvelopeValidator.cs` di dalam `solusi/latihan-4/` mencetak `LULUS EventEnvelopeValidator`, dan envelope dengan `EventId` kosong ditolak (`false`).

## Ringkasan

- Memanggil modul lain secara sinkron di dalam satu request menciptakan temporal coupling; gunakan domain event dan pola pub/sub agar modul pengirim dan penerima berevolusi secara independen dengan eventual consistency.
- Dual write antara database dan message broker rentan kehilangan event atau menghasilkan event palsu; transactional outbox pattern menyatukan penulisan data bisnis dan `OutboxMessage` dalam satu transaksi ACID lokal.
- Pada `RabbitMQ.Client` 7.x, gunakan API asinkron penuh (`BasicPublishAsync`, `BasicGetAsync`, `BasicAckAsync`, `BasicNackAsync`), deklarasikan exchange serta queue sebagai `durable: true`, dan tandai pesan dengan `DeliveryModes.Persistent`.
- Karena broker memberikan jaminan at-least-once delivery, setiap consumer wajib bersifat idempoten dengan melacak `EventId` yang sudah diproses (`ProcessedEvents`).
- Batasi jumlah percobaan ulang pada pesan bermasalah (5 kali pada M2) dan arahkan kegagalan permanen melalui `BasicNackAsync(..., requeue: false)` ke Dead-Letter Exchange (`erp.dlx`) dan Dead-Letter Queue (`erp.gr.journal.dlq`).
- Pisahkan simulator in-memory (`ErpOutboxBrokerService`) untuk feedback loop test yang cepat dari adapter broker nyata (`RabbitMqOutboxRelay`) untuk verifikasi topologi dan AMQP end-to-end.

## Referensi resmi

- [Asynchronous messaging options in Azure and .NET (Microsoft Learn)](https://learn.microsoft.com/en-us/azure/architecture/guide/technology-choices/messaging)
- [RabbitMQ .NET Client 7.x API Guide](https://www.rabbitmq.com/client-libraries/dotnet-api-guide)
- [RabbitMQ Dead Letter Exchanges](https://www.rabbitmq.com/docs/dlx)
- [RabbitMQ Reliability Guide (Publisher Confirms & Consumer Acknowledgements)](https://www.rabbitmq.com/docs/reliability)
- [Azure Service Bus queues, topics, and dead-letter queues (Microsoft Learn)](https://learn.microsoft.com/en-us/azure/service-bus-messaging/service-bus-dead-letter-queues)
- [Wolverine Durable Outbox & Messaging Documentation](https://wolverinefx.net/guide/durability/)

## Checkpoint capstone

Terapkan modul ini ke [Capstone Mini ERP Manufaktur — Milestone M2](../../capstone-erp-manufaktur/README.md):

- [ ] Tabel `OutboxMessage` tersimpan dalam satu transaksi database bersama pencatatan Goods Receipt (`M2-F07`), sehingga event tidak hilang saat broker mati.
- [ ] Relay outbox mengirimkan event ke `RabbitMQ` (lokal) atau `Azure Service Bus` (cloud) ketika broker pulih, dan jurnal persediaan otomatis tercipta tepat satu kali melalui consumer yang idempoten (`ProcessedEvents`).
- [ ] Poison message yang gagal diproses 5 kali berturut-turut dipindahkan ke Dead-Letter Queue (`DLQ`) tanpa memblokir antrean utama.

---

← [31 · Background jobs & scheduling](../31-background-jobs-dan-scheduling/README.md) · [Bagian III](../README.md) · [Silabus](../../../SILABUS.md) · [33 · HTTP client, integrasi pihak ketiga & resilience](../33-http-client-integrasi-pihak-ketiga-dan-resilience/README.md) →
