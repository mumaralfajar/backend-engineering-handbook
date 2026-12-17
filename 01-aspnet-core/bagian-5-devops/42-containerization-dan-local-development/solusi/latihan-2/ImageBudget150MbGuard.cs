using System.Diagnostics;

Debug.Assert(WithinBudget(118.5, 150.0));
Debug.Assert(!WithinBudget(220.0, 150.0));
Console.WriteLine("LULUS: ImageBudget150MbGuard");

static bool WithinBudget(double sizeMb, double limitMb) => sizeMb > 0 && sizeMb < limitMb;
