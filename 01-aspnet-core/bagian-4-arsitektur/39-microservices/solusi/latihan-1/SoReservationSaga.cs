using System.Diagnostics;

decimal stock = 100m;
string statusFail = RunSaga(ref stock, 25m, postStepOk: false);
Debug.Assert(statusFail == "ReservationFailed" && stock == 100m);

string statusOk = RunSaga(ref stock, 25m, postStepOk: true);
Debug.Assert(statusOk == "Confirmed" && stock == 75m);
Console.WriteLine("LULUS: SoReservationSaga");

static string RunSaga(ref decimal availableStock, decimal qty, bool postStepOk)
{
    if (availableStock < qty) return "ReservationFailed";
    availableStock -= qty;
    if (!postStepOk)
    {
        availableStock += qty; // Kompensasi
        return "ReservationFailed";
    }
    return "Confirmed";
}
