using System.Diagnostics;

string[] clientFields = ["sku", "qty", "idempotency_key"];
string[] serverProtoFields = ["sku", "qty", "idempotency_key", "warehouse_code"];

Debug.Assert(IsContractCompatible(clientFields, serverProtoFields));
Debug.Assert(!IsContractCompatible(["sku", "legacy_qty"], serverProtoFields));
Console.WriteLine("LULUS: GrpcProtoContractCheck");

static bool IsContractCompatible(IEnumerable<string> requiredByClient, IEnumerable<string> providedByServer)
{
    var serverSet = new HashSet<string>(providedByServer);
    return requiredByClient.All(serverSet.Contains);
}
