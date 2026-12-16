var store = new Dictionary<string, (string Tag, string Val)>
{
    ["item:MM-160:detail"] = ("item:MM-160", "Meja"),
    ["item:MM-160:price"] = ("item:MM-160", "1500000"),
    ["item:KM-01:detail"] = ("item:KM-01", "Kursi")
};

foreach (var key in store.Where(x => x.Value.Tag == "item:MM-160").Select(x => x.Key).ToList())
    store.Remove(key);

if (store.ContainsKey("item:MM-160:detail") || store.ContainsKey("item:MM-160:price") || !store.ContainsKey("item:KM-01:detail"))
    throw new Exception("Evict by tag tidak sesuai");

Console.WriteLine("LULUS TagCacheInvalidator");
