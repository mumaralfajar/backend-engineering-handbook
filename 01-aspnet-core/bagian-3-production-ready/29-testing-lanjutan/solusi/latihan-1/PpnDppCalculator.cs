decimal lineNet = Math.Round(10m * 1_500_000m * (1m - 0.05m), 0, MidpointRounding.AwayFromZero);
decimal dpp = Math.Round(lineNet * 11m / 12m, 0, MidpointRounding.AwayFromZero);
decimal ppn = Math.Round(dpp * 0.12m, 0, MidpointRounding.AwayFromZero);

if (dpp != 13_062_500m || ppn != 1_567_500m)
    throw new Exception($"BR-24 tidak cocok: dpp={dpp}, ppn={ppn}");

Console.WriteLine("LULUS PpnDppCalculator");
