string[] sumber = ["JATI-01", "JATI-02", "JATI-03", "JATI-04"];

int hitungEnum = 0;
IEnumerable<string> streamMalas = BacaStream(() => hitungEnum++);
_ = streamMalas.Count();
_ = streamMalas.Last();

int hitungList = 0;
IReadOnlyList<string> daftarMateri = [.. BacaStream(() => hitungList++)];
_ = daftarMateri.Count;
_ = daftarMateri[^1];

Console.WriteLine($"Panggilan sumber IEnumerable={hitungEnum} kali | IReadOnlyList={hitungList} kali");

List<string> keranjang = ["KRS-01", "MJA-02"];
TambahJikaBelumAda(keranjang, "LMR-03");
Console.WriteLine($"Mutasi via ICollection berhasil, total={keranjang.Count}");

IEnumerable<string> BacaStream(Action catat)
{
    foreach (string s in sumber)
    {
        catat();
        yield return s;
    }
}

static void TambahJikaBelumAda(ICollection<string> target, string item)
{
    if (!target.Contains(item))
    {
        target.Add(item);
    }
}
