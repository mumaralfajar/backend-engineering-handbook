decimal qty = 10m + 5m;
decimal totalVal = 80_000_000m + (5m * 8_600_000m);
decimal avg = Math.Round(totalVal / qty, 6, MidpointRounding.AwayFromZero);
decimal outVal = Math.Round(4m * avg, 4, MidpointRounding.AwayFromZero);
decimal remVal = totalVal - outVal;

if (avg != 8_200_000m || remVal != 90_200_000m)
    throw new Exception($"BR-13 tidak cocok: avg={avg}, remVal={remVal}");

Console.WriteLine("LULUS MovingAverageBuilder");
