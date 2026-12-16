var outbox = new Dictionary<string, bool> { ["ev-1"] = false, ["ev-2"] = false };

int Dispatch(bool brokerOnline)
{
    if (!brokerOnline) return 0;
    int count = 0;
    foreach (var k in outbox.Where(x => !x.Value).Select(x => x.Key).ToList())
    {
        outbox[k] = true;
        count++;
    }
    return count;
}

if (Dispatch(false) != 0) throw new Exception("Saat broker mati tidak boleh dispatch");
if (Dispatch(true) != 2) throw new Exception("Harus dispatch 2 pesan saat pulih");
if (Dispatch(true) != 0) throw new Exception("Tidak boleh kirim ulang pesan Published");

Console.WriteLine("LULUS OutboxDispatcher");
