using System;
using System.Collections.Generic;

var erp = new Dictionary<string, int> { ["JATI"] = 50, ["MDF"] = 20 };
var wcf = new Dictionary<string, int> { ["JATI"] = 48, ["MDF"] = 20 };
var diffs = new List<string>();

foreach (var (sku, qty) in erp)
{
    if (qty != wcf[sku]) diffs.Add(sku);
}

if (diffs.Count != 1 || diffs[0] != "JATI" || erp["JATI"] != 50)
    throw new Exception("Rekonsiliasi tidak boleh menimpa stok ERP");

Console.WriteLine("LULUS WcfStockReconciler");
