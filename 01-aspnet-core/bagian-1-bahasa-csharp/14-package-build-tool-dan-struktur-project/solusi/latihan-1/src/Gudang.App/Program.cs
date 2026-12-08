using Gudang.Domain;

var barang = new StokBarang("KAYU-JATI-01", 450_000m, 4);
Console.WriteLine($"SOLUSI_SLNX_OK | {barang.Kode}={barang.NilaiStok()}");
