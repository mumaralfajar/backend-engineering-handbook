using System;

static string ResolveCluster(string op) => op switch
{
    "GetBinStock" => "inventory-net10",
    "ConfirmTransfer" => "wcf-surabaya-legacy",
    _ => "wcf-surabaya-legacy",
};

if (ResolveCluster("GetBinStock") != "inventory-net10") throw new Exception("GetBinStock harus ke .NET 10");
if (ResolveCluster("ConfirmTransfer") != "wcf-surabaya-legacy") throw new Exception("ConfirmTransfer harus ke WCF lama");

Console.WriteLine("LULUS YarpStranglerRouteTable");
