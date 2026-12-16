using System.Diagnostics;

var projector = new PpicProjector();
projector.Apply(new GoodsReceived("RM-STL-01", 80m));
projector.Apply(new MaterialIssued("RM-STL-01", 30m));

var view = projector.GetView("RM-STL-01");
Debug.Assert(view.TotalIn == 80m && view.TotalOut == 30m && view.Balance == 50m);
Console.WriteLine("LULUS: PpicReadModelProjector");

sealed record GoodsReceived(string Sku, decimal Qty);
sealed record MaterialIssued(string Sku, decimal Qty);
sealed record PpicSummary(decimal TotalIn, decimal TotalOut, decimal Balance);

sealed class PpicProjector
{
    private readonly Dictionary<string, PpicSummary> _views = new();

    public void Apply(object ev)
    {
        switch (ev)
        {
            case GoodsReceived r:
            {
                var cur = _views.GetValueOrDefault(r.Sku, new PpicSummary(0m, 0m, 0m));
                _views[r.Sku] = new PpicSummary(cur.TotalIn + r.Qty, cur.TotalOut, cur.Balance + r.Qty);
                break;
            }
            case MaterialIssued i:
            {
                var cur = _views.GetValueOrDefault(i.Sku, new PpicSummary(0m, 0m, 0m));
                _views[i.Sku] = new PpicSummary(cur.TotalIn, cur.TotalOut + i.Qty, cur.Balance - i.Qty);
                break;
            }
        }
    }

    public PpicSummary GetView(string sku) => _views[sku];
}
