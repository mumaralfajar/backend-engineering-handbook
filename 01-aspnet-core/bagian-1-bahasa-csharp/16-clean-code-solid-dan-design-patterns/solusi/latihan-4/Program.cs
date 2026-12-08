if (args.Length != 2)
{
    Console.Error.WriteLine("Pemakaian: MiddlewarePipelineCli <token> <peran>");
    return 2;
}

var request = new RequestMasuk(args[0], args[1]);
var chain = new RantaiHandler()
    .Tambah((req, next) => req.Token.StartsWith("TOK-", StringComparison.Ordinal)
        ? next()
        : (2, "HTTP_401 | Token tidak sah"))
    .Tambah((req, next) => req.Peran is "ADMIN" or "KASIR"
        ? next()
        : (2, "HTTP_403 | Peran ditolak"));

var (kodeKeluar, pesan) = chain.Jalankan(request, _ => (0, "HTTP_200 | Akses diizinkan"));
if (kodeKeluar == 0)
{
    Console.WriteLine(pesan);
}
else
{
    Console.Error.WriteLine(pesan);
}
return kodeKeluar;

internal sealed record RequestMasuk(string Token, string Peran);

internal sealed class RantaiHandler
{
    private readonly List<Func<RequestMasuk, Func<(int, string)>, (int, string)>> _steps = [];

    public RantaiHandler Tambah(Func<RequestMasuk, Func<(int, string)>, (int, string)> step)
    {
        _steps.Add(step);
        return this;
    }

    public (int, string) Jalankan(RequestMasuk req, Func<RequestMasuk, (int, string)> terminal)
    {
        Func<(int, string)> next = () => terminal(req);
        for (int i = _steps.Count - 1; i >= 0; i--)
        {
            var current = _steps[i];
            var downstream = next;
            next = () => current(req, downstream);
        }
        return next();
    }
}
