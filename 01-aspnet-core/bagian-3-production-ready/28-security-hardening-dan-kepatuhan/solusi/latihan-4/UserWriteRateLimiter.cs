int quota = 2;
int used = 0;

(int Status, int RetryAfter) TryRequest()
{
    if (used >= quota) return (429, 60);
    used++;
    return (200, 0);
}

if (TryRequest().Status != 200 || TryRequest().Status != 200) throw new Exception("2 request awal harus 200");
var third = TryRequest();
if (third.Status != 429 || third.RetryAfter != 60) throw new Exception("Request ke-3 wajib 429 + Retry-After");

Console.WriteLine("LULUS UserWriteRateLimiter");
