using System.Diagnostics;

Debug.Assert(MeetsNfr12(rpoMinutes: 10, rtoMinutes: 40));
Debug.Assert(!MeetsNfr12(rpoMinutes: 25, rtoMinutes: 40));
Console.WriteLine("LULUS: PitrRestoreDrillCheck");

static bool MeetsNfr12(int rpoMinutes, int rtoMinutes) => rpoMinutes <= 15 && rtoMinutes <= 60;
