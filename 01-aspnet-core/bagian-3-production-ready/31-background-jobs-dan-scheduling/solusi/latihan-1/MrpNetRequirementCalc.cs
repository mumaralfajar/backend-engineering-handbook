decimal Planned(decimal onHand, decimal receipts, decimal gross, decimal safety, decimal mult, decimal minQty)
{
    decimal net = Math.Max(0m, safety - (onHand + receipts - gross));
    return net == 0m ? 0m : Math.Max(minQty, Math.Ceiling(net / mult) * mult);
}

decimal km01 = Planned(30m, 50m, 200m, 20m, 10m, 10m);
decimal jati = Planned(2.0m, 0.5m, km01 * 0.025m * 1.10m, 1.0m, 0.5m, 1.0m);

if (km01 != 140m || jati != 2.5m) throw new Exception($"MRP salah: km01={km01}, jati={jati}");
Console.WriteLine("LULUS MrpNetRequirementCalc");
