using System.Diagnostics;

var result = CreatePurchaseOrderSlice.Handle(new CreatePoRequest("SUP-001", "RM-STL-01", 50m));
Debug.Assert(result.PoNumber.StartsWith("PO-"));
Debug.Assert(result.Status == "DRAFT");

bool bad = false;
try
{
    CreatePurchaseOrderSlice.Handle(new CreatePoRequest("", "RM-STL-01", 0m));
}
catch (ArgumentException)
{
    bad = true;
}
Debug.Assert(bad);
Console.WriteLine("LULUS: VerticalSlicePoHandler");

sealed record CreatePoRequest(string SupplierCode, string Sku, decimal Qty);
sealed record CreatePoResponse(string PoNumber, string Status);

static class CreatePurchaseOrderSlice
{
    public static CreatePoResponse Handle(CreatePoRequest req)
    {
        if (string.IsNullOrWhiteSpace(req.SupplierCode) || req.Qty <= 0m)
        {
            throw new ArgumentException("Data PO tidak valid");
        }
        return new CreatePoResponse($"PO-{req.SupplierCode}-001", "DRAFT");
    }
}
