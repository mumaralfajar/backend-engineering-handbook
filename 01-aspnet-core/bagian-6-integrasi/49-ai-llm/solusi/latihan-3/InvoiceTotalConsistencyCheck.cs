using System;

static string ClassifyInvoice(decimal subtotal, decimal ppn, decimal total) =>
    subtotal + ppn == total ? "Draft" : "NeedsReview";

if (ClassifyInvoice(100_000m, 11_000m, 111_000m) != "Draft")
    throw new Exception("Invoice konsisten harus Draft");
if (ClassifyInvoice(100_000m, 11_000m, 120_000m) != "NeedsReview")
    throw new Exception("Invoice selisih harus NeedsReview");

Console.WriteLine("LULUS InvoiceTotalConsistencyCheck");
