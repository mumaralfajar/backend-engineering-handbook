if (args.Length != 1)
{
    Console.Error.WriteLine("Pemakaian: CekStrukturSolusiCli <folder-workspace>");
    return 2;
}

string root = args[0];
if (!Directory.Exists(root))
{
    Console.Error.WriteLine($"Folder tidak ditemukan: {root}");
    return 2;
}

bool adaSlnx = Directory.GetFiles(root, "*.slnx").Length > 0;
bool adaBuildProps = File.Exists(Path.Combine(root, "Directory.Build.props"));
bool adaSrc = Directory.Exists(Path.Combine(root, "src"));
bool adaTests = Directory.Exists(Path.Combine(root, "tests"));

if (!adaSlnx || !adaBuildProps || !adaSrc || !adaTests)
{
    Console.Error.WriteLine(
        $"Struktur tidak lengkap: slnx={adaSlnx} props={adaBuildProps} src={adaSrc} tests={adaTests}");
    return 2;
}

Console.WriteLine($"STRUKTUR_VALID | root={Path.GetFileName(Path.GetFullPath(root))}");
return 0;
