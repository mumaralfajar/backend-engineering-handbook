// File: model-inventori/ModelGudang.cs
using System.Globalization;

namespace Belajar.Oop1.ModelInventori;

// Class helper dengan access modifier 'file' hanya terlihat di berkas ini
file static class ValidasiKodeHelper
{
    public static string WajibTidakKosong(string nilai, string namaParam)
    {
        if (string.IsNullOrWhiteSpace(nilai))
        {
            throw new ArgumentException($"{namaParam} tidak boleh kosong.", namaParam);
        }
        return nilai.Trim().ToUpperInvariant();
    }
}

// Object initializer dengan modifier required + init agar tidak bisa diubah sesudah inisialisasi
public sealed class PesananHeader
{
    public required string Nomor { get; init; }
    public required string Pemesan { get; init; }
    public string Catatan { get; init; } = "Standar";
}

// Property menggunakan contextual keyword 'field' C# 14 + class reference semantics
public sealed class ItemHargaProduk
{
    public static readonly CultureInfo IdCulture = CultureInfo.GetCultureInfo("id-ID");

    public string Sku { get; }

    public decimal HargaSatuan
    {
        get => field;
        set
        {
            if (value < 0m)
            {
                throw new ArgumentOutOfRangeException(nameof(value), "Harga satuan tidak boleh negatif.");
            }
            field = value;
        }
    }

    public ItemHargaProduk(string sku, decimal hargaAwal)
    {
        Sku = ValidasiKodeHelper.WajibTidakKosong(sku, nameof(sku));
        HargaSatuan = hargaAwal;
    }

    public string FormatHarga() => string.Format(IdCulture, "Rp {0:N0}", HargaSatuan);
}

// Primary constructor (C# 12+) + enkapsulasi state private + static member
public sealed class GudangCabang(string kodeCabang, int kapasitasMaks)
{
    private static int _jumlahInstance;

    private readonly string _kode = ValidasiKodeHelper.WajibTidakKosong(kodeCabang, nameof(kodeCabang));
    private int _stokTersimpan;

    public string Kode => _kode;
    public int KapasitasMaks { get; } = kapasitasMaks > 0
        ? kapasitasMaks
        : throw new ArgumentOutOfRangeException(nameof(kapasitasMaks), "Kapasitas harus > 0.");

    public int StokTersimpan => _stokTersimpan;

    public static int TotalGudangDibuat => _jumlahInstance;

    public static GudangCabang BuatGudangSemarang()
    {
        _jumlahInstance++;
        return new GudangCabang("SMG-01", 100);
    }

    public bool TryMasukStok(int jumlah)
    {
        if (jumlah <= 0 || _stokTersimpan + jumlah > KapasitasMaks)
        {
            return false;
        }
        _stokTersimpan += jumlah;
        return true;
    }

    public bool TryKeluarkanStok(int jumlah)
    {
        if (jumlah <= 0 || jumlah > _stokTersimpan)
        {
            return false;
        }
        _stokTersimpan -= jumlah;
        return true;
    }
}

// Struct vs Class: readonly record struct bertipe nilai (copy semantics, bebas mutasi bersama)
public readonly record struct DimensiPaket(int PanjangCm, int LebarCm, int TinggiCm)
{
    public int VolumeCm3 => PanjangCm * LebarCm * TinggiCm;
}

// Pengantar record class: kesetaraan berbasis nilai & non-destructive mutation 'with'
public sealed record KatalogProduk(string Sku, string Nama, decimal Harga);
