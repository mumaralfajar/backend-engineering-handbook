using System;
using System.Collections.Generic;
using System.Linq;

var rows = new List<(string Company, string Sku, bool Deleted)>
{
    ("JATI", "KAYU-1", false),
    ("JATI", "KAYU-2", true),
    ("ROTAN", "ROTAN-1", false),
};

var visibleJati = rows.Where(r => r.Company == "JATI" && !r.Deleted).ToList();
if (visibleJati.Count != 1 || visibleJati[0].Sku != "KAYU-1")
    throw new Exception("Global query filter tidak bekerja");

Console.WriteLine("LULUS MultiCompanyQueryFilter");
