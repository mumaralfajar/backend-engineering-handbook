using System.Diagnostics;

string line = FormatMetric("minierp_sales_orders_confirmed_total", 15);
Debug.Assert(line == "minierp_sales_orders_confirmed_total 15");
Console.WriteLine("LULUS: ErpPrometheusMetrics");

static string FormatMetric(string name, long value) => $"{name} {value}";
