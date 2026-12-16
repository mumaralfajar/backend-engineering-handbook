var assignedWarehouses = new Dictionary<string, HashSet<string>>
{
    ["gudang.jepara"] = ["WH-JEPARA"],
    ["gudang.sby"] = ["WH-SURABAYA"]
};

bool CanMutateWarehouse(string user, string warehouseCode) =>
    assignedWarehouses.TryGetValue(user, out var set) && set.Contains(warehouseCode);

if (!CanMutateWarehouse("gudang.jepara", "WH-JEPARA")) throw new Exception("Gudang tugas harus diizinkan");
if (CanMutateWarehouse("gudang.jepara", "WH-SURABAYA")) throw new Exception("Gudang lain wajib ditolak");

Console.WriteLine("LULUS WarehousePolicyEvaluator");
