using Humanizer;

string judul = "rak_buku_minimalis".Titleize();
string unit = "unit".ToQuantity(5);
Console.WriteLine($"CPM_OK | {judul} ({unit})");
