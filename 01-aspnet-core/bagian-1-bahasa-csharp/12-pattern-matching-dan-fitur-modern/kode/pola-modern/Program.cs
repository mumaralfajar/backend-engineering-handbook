// File: pola-modern/Program.cs
using Belajar.Modern.PolaModern;

Console.WriteLine("=== PT Jati Rekaan Furnitama — Pattern Matching & C# 14 ===");

// 1. Type + property + relational pattern + C# 14 extension property & method
var orderSmg = new OrderReguler("krs-01".NormalisasiSku(), 120, "Semarang");
var orderVip = new OrderEkspres("EKS-09", 15_000_000m, true);
Console.WriteLine(
    $"SwitchPattern: {orderSmg.LabelRingkas()} => {MesinEvaluasiPola.KlasifikasiInstruksi(orderSmg)} | " +
    $"VIP => {MesinEvaluasiPola.KlasifikasiInstruksi(orderVip)}");

// 2. Collection expression + spread '..' + list pattern
string[] batchPagi = ["KRS-01", "MJ-02"];
string[] batchSiang = ["LMR-03"];
string[] gabungan = [.. batchPagi, .. batchSiang, "RAK-04"];
Console.WriteLine($"CollectionListPattern: len={gabungan.Length} | rute={MesinEvaluasiPola.AnalisisRuteSku(gabungan)}");

// 3. Required member + C# 14 'field' keyword + null-conditional assignment '?.'
var konfig = new KonfigCabangGudang { KodeCabang = "SMG-PUSAT", BatasAntrean = 250 };
KonfigCabangGudang? cabangKosong = null;
cabangKosong?.CatatanOperasional = "Tidak dijalankan karena null";
KonfigCabangGudang? cabangAktif = konfig;
cabangAktif?.CatatanOperasional = "SIAP_OPERASIONAL";
Console.WriteLine($"CSharp14FieldNullCond: batas={konfig.BatasAntrean} | catatan={cabangAktif?.CatatanOperasional}");

// 4. Raw string literal JSON
string jsonRingkas = MesinEvaluasiPola.FormatPayloadJson(konfig.KodeCabang, gabungan.Length, "AKTIF");
Console.WriteLine($"RawStringJsonLineCount={jsonRingkas.Split('\n').Length} | hasCabang={jsonRingkas.Contains("\"SMG-PUSAT\"")}");
