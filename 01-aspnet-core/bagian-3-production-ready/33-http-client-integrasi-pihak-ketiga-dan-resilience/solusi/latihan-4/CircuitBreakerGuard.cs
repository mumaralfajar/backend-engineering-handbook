var window = new Queue<bool>();
bool isOpen = false;

void Record(bool ok)
{
    window.Enqueue(ok);
    if (window.Count > 4) window.Dequeue();
    if (window.Count == 4 && window.Count(x => !x) * 2 >= 4) isOpen = true;
}

Record(true);
Record(false);
Record(true);
if (isOpen) throw new Exception("Belum boleh terbuka");
Record(false);
if (!isOpen) throw new Exception("50% gagal wajib membuka circuit");

Console.WriteLine("LULUS CircuitBreakerGuard");
