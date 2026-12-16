var cacheable = new HashSet<string> { "MASTER_ITEM", "AVAILABLE_SUMMARY" };

bool CanCache(string queryKind) => cacheable.Contains(queryKind);

if (!CanCache("MASTER_ITEM") || !CanCache("AVAILABLE_SUMMARY"))
    throw new Exception("Data katalog/ringkasan boleh di-cache");
if (CanCache("TRANSACTIONAL_STOCK_CHECK"))
    throw new Exception("Validasi stok transaksional dilarang memakai cache");

Console.WriteLine("LULUS StockCachePolicyGuard");
