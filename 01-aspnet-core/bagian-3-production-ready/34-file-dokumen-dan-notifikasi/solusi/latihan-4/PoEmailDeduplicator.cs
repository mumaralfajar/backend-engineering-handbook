var sent = new HashSet<string>();
int count = 0;

void SendPoEmail(string key)
{
    if (sent.Add(key)) count++;
}

SendPoEmail("PO:JRF:00001");
SendPoEmail("PO:JRF:00001");
if (count != 1) throw new Exception("Email PO duplikat tidak boleh terkirim ulang");

Console.WriteLine("LULUS PoEmailDeduplicator");
