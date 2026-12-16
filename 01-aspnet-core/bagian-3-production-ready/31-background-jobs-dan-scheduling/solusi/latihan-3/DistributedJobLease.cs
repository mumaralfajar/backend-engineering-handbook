var t0 = new DateTimeOffset(2026, 6, 15, 18, 0, 0, TimeSpan.Zero);
string? owner = null;
DateTimeOffset leaseUntil = DateTimeOffset.MinValue;

bool TryAcquire(string worker, DateTimeOffset now)
{
    if (owner is not null && now < leaseUntil && owner != worker) return false;
    owner = worker;
    leaseUntil = now.AddMinutes(5);
    return true;
}

if (!TryAcquire("pod-1", t0)) throw new Exception("pod-1 harus dapat lock");
if (TryAcquire("pod-2", t0.AddMinutes(2))) throw new Exception("pod-2 wajib ditolak");
if (!TryAcquire("pod-2", t0.AddMinutes(6))) throw new Exception("pod-2 boleh ambil setelah lease habis");

Console.WriteLine("LULUS DistributedJobLease");
