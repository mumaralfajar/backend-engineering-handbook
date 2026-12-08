// File: kelola-koleksi/AnalisKoleksi.cs
using System.Collections.Frozen;
using System.Collections.Immutable;
using System.Globalization;

namespace Belajar.Collections.KelolaKoleksi;

public static class AnalisKoleksi
{
    public static readonly CultureInfo IdCulture = CultureInfo.GetCultureInfo("id-ID");

    public static string FormatRupiah(decimal nilai) =>
        string.Format(IdCulture, "Rp {0:N0}", nilai);

    // 1. Array 1D, multidimensional 2D [baris, kolom], jagged [][], dan collection expression
    public static (int TotalStokRak, string[] GabunganZona) RingkasPetaGudang(
        int[,] stokRak,
        string[][] ruteHarian)
    {
        int total = 0;
        for (int baris = 0; baris < stokRak.GetLength(0); baris++)
        {
            for (int kolom = 0; kolom < stokRak.GetLength(1); kolom++)
            {
                total += stokRak[baris, kolom];
            }
        }

        // Collection expression & spread operator (C# 12+)
        string[] gabungan = [.. ruteHarian[0], .. ruteHarian[1]];
        return (total, gabungan);
    }

    // 2. HashSet untuk deduplikasi dan irisan SKU aktif antar gudang
    public static (IReadOnlyList<string> Unik, IReadOnlyList<string> Irisan) AnalisisSkuGudang(
        IReadOnlyList<string> gudangSemarang,
        IReadOnlyList<string> gudangSurabaya)
    {
        HashSet<string> setSemarang = new(gudangSemarang, StringComparer.OrdinalIgnoreCase);
        HashSet<string> setSurabaya = new(gudangSurabaya, StringComparer.OrdinalIgnoreCase);

        HashSet<string> irisan = new(setSemarang, StringComparer.OrdinalIgnoreCase);
        irisan.IntersectWith(setSurabaya);

        List<string> urutUnik = [.. setSemarang];
        urutUnik.Sort(StringComparer.OrdinalIgnoreCase);

        List<string> urutIrisan = [.. irisan];
        urutIrisan.Sort(StringComparer.OrdinalIgnoreCase);
        return (urutUnik, urutIrisan);
    }

    // 3. Dictionary dengan TryGetValue + FrozenDictionary untuk lookup baca-banyak
    public static FrozenDictionary<string, decimal> BangunKatalogBeku(
        IEnumerable<KeyValuePair<string, decimal>> entriHarga) =>
        entriHarga.ToFrozenDictionary(StringComparer.OrdinalIgnoreCase);

    public static bool TryHitungNilaiOrder(
        FrozenDictionary<string, decimal> katalog,
        string sku,
        int qty,
        out decimal subtotal)
    {
        if (qty <= 0 || !katalog.TryGetValue(sku, out decimal hargaSatuan))
        {
            subtotal = 0m;
            return false;
        }

        subtotal = hargaSatuan * qty;
        return true;
    }

    // 4. Queue (FIFO), Stack (LIFO), dan LinkedList (sisip node tengah)
    public static (IReadOnlyList<string> HasilAntrean, string? RevisiTerakhir, IReadOnlyList<string> JalurFinal)
        SimulasiAlurGudang()
    {
        Queue<string> antreanKirim = new();
        antreanKirim.Enqueue("ORD-101");
        antreanKirim.Enqueue("ORD-102");
        antreanKirim.Enqueue("ORD-103");

        List<string> selesai = new(capacity: 2);
        while (selesai.Count < 2 && antreanKirim.TryDequeue(out string? kode))
        {
            selesai.Add(kode);
        }

        Stack<string> riwayatRevisi = new();
        riwayatRevisi.Push("RAK-A1:+5");
        riwayatRevisi.Push("RAK-B2:-2");
        riwayatRevisi.TryPop(out string? undoTerakhir);

        LinkedList<string> jalurMuat = new(["TRUK-01", "TRUK-02", "TRUK-04"]);
        LinkedListNode<string>? nodeTengah = jalurMuat.Find("TRUK-02");
        if (nodeTengah is not null)
        {
            jalurMuat.AddAfter(nodeTengah, "TRUK-VIP");
        }

        return (selesai, undoTerakhir, [.. jalurMuat]);
    }

    // 5. Jebakan multiple enumeration pada IEnumerable<T> vs IReadOnlyList<T>
    public static (int HitunganDenganEnumerable, int HitunganDenganList) DemoMultipleEnumeration(string[] sumber)
    {
        int panggilEnumerable = 0;
        IEnumerable<string> stream = BacaDenganCounter(() => panggilEnumerable++);
        int count1 = stream.Count();
        int count2 = string.Join(",", stream).Split(',').Length;
        _ = count1 + count2;

        int panggilList = 0;
        IReadOnlyList<string> materi = [.. BacaDenganCounter(() => panggilList++)];
        int countList1 = materi.Count;
        int countList2 = string.Join(",", materi).Split(',').Length;
        _ = countList1 + countList2;

        return (panggilEnumerable, panggilList);

        IEnumerable<string> BacaDenganCounter(Action onRead)
        {
            foreach (string sku in sumber)
            {
                onRead();
                yield return sku;
            }
        }
    }

    // 6. ImmutableList: mutasi menghasilkan snapshot baru tanpa merusak snapshot lama
    public static (ImmutableList<string> SnapshotAwal, ImmutableList<string> SnapshotBaru) TambahSnapshot(
        ImmutableList<string> awal,
        string skuBaru) =>
        (awal, awal.Add(skuBaru));

    // 7. Big-O deterministik: hitung jumlah langkah pencarian tepat
    public static (int LangkahLinear, int LangkahBinary, int LangkahHash) BandingkanLangkahPencarian(
        int ukuranData,
        string targetSku)
    {
        List<string> listTerurut = new(capacity: ukuranData);
        HashSet<string> setHash = new(capacity: ukuranData, StringComparer.Ordinal);
        for (int i = 1; i <= ukuranData; i++)
        {
            string sku = $"JATI-{i:D5}";
            listTerurut.Add(sku);
            setHash.Add(sku);
        }

        int langkahLinear = 0;
        foreach (string sku in listTerurut)
        {
            langkahLinear++;
            if (sku == targetSku)
            {
                break;
            }
        }

        int langkahBinary = 0;
        int kiri = 0;
        int kanan = listTerurut.Count - 1;
        while (kiri <= kanan)
        {
            langkahBinary++;
            int tengah = kiri + (kanan - kiri) / 2;
            int cmp = string.CompareOrdinal(listTerurut[tengah], targetSku);
            if (cmp == 0) break;
            if (cmp < 0) kiri = tengah + 1;
            else kanan = tengah - 1;
        }

        // Hash lookup membandingkan bucket langsung O(1) rata-rata
        int langkahHash = setHash.Contains(targetSku) ? 1 : 0;
        return (langkahLinear, langkahBinary, langkahHash);
    }
}
