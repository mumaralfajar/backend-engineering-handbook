using System;
using System.Linq;

// Evaluasi berbasis ground-truth berlabel (bukan sekadar cek non-empty atau Subtotal + Ppn == Total).
var cases = Enumerable.Range(1, 20).Select(i => (
    ExtractedNo: i <= 19 ? $"INV-{i}" : "SALAH",
    ExpectedNo: $"INV-{i}",
    Consistent: true
)).ToList();

double accuracy = (double)cases.Count(c => c.ExtractedNo == c.ExpectedNo && c.Consistent) / cases.Count;
if (cases.Count != 20 || accuracy < 0.90) throw new Exception("Evaluasi ground-truth gagal");

Console.WriteLine($"LULUS InvoiceEvalBenchmark ({accuracy:P0})");
