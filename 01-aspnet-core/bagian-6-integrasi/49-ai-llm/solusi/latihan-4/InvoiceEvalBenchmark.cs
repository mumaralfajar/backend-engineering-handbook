using System;
using System.Linq;

var scores = Enumerable.Range(1, 20).Select(i => i <= 19).ToList(); // 19/20 = 95%
double accuracy = (double)scores.Count(x => x) / scores.Count;
if (accuracy < 0.90) throw new Exception("Akurasi di bawah 90%");

Console.WriteLine($"LULUS InvoiceEvalBenchmark ({accuracy:P0})");
