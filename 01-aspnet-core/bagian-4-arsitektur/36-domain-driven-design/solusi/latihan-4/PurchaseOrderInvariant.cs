using System.Diagnostics;

var po = new PurchaseOrder("PO-101");
bool emptyRejected = false;
try
{
    po.Approve();
}
catch (InvalidOperationException)
{
    emptyRejected = true;
}
Debug.Assert(emptyRejected);

po.AddLine("RM-STL-01", 10m);
po.Approve();
Debug.Assert(po.Status == "APPROVED");
Console.WriteLine("LULUS: PurchaseOrderInvariant");

sealed class PurchaseOrder(string number)
{
    private readonly List<(string Sku, decimal Qty)> _lines = [];
    public string Number { get; } = number;
    public string Status { get; private set; } = "DRAFT";

    public void AddLine(string sku, decimal qty) => _lines.Add((sku, qty));

    public void Approve()
    {
        if (Status != "DRAFT" || _lines.Count == 0)
        {
            throw new InvalidOperationException("PO tidak memenuhi syarat approve");
        }
        Status = "APPROVED";
    }
}
