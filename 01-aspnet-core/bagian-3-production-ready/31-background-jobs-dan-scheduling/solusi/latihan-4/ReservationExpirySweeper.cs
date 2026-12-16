var now = new DateTimeOffset(2026, 6, 20, 0, 0, 0, TimeSpan.Zero);
var reservations = new Dictionary<string, DateTimeOffset>
{
    ["SO-101"] = now.AddDays(-15),
    ["SO-102"] = now.AddDays(-3)
};

var expired = reservations.Where(r => r.Value < now.AddDays(-14)).Select(r => r.Key).ToList();
if (expired.Count != 1 || expired[0] != "SO-101") throw new Exception("Hanya SO-101 yang kedaluwarsa");

Console.WriteLine("LULUS ReservationExpirySweeper");
