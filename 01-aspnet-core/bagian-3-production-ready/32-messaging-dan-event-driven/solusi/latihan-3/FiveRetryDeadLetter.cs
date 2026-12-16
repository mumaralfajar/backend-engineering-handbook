var dlq = new List<string>();

string RouteFailure(string id, int failCount)
{
    if (failCount >= 5)
    {
        dlq.Add(id);
        return "DLQ";
    }
    return "RETRY";
}

if (RouteFailure("ev-p", 4) != "RETRY") throw new Exception("Gagal ke-4 masih harus retry");
if (RouteFailure("ev-p", 5) != "DLQ" || dlq.Count != 1) throw new Exception("Gagal ke-5 wajib masuk DLQ");

Console.WriteLine("LULUS FiveRetryDeadLetter");
