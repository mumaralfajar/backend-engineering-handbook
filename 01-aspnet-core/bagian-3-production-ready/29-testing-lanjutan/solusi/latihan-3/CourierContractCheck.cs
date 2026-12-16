bool HasContract(Dictionary<string, string?> payload) =>
    new[] { "trackingNo", "deliveryOrderNo", "status" }.All(k => payload.TryGetValue(k, out var v) && !string.IsNullOrEmpty(v));

if (!HasContract(new() { ["trackingNo"] = "EXP-1", ["deliveryOrderNo"] = "DO-1", ["status"] = "DELIVERED" }))
    throw new Exception("Kontrak lengkap harus valid");
if (HasContract(new() { ["trackingNo"] = "EXP-1" }))
    throw new Exception("Kontrak tidak lengkap harus gagal");

Console.WriteLine("LULUS CourierContractCheck");
