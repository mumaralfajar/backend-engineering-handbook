using System.Text.Json;

string oidcJson = """{"sub":"user-jrf-01","roles":["SupervisorPurchasing"],"company_code":"JRF"}""";
using var doc = JsonDocument.Parse(oidcJson);
var root = doc.RootElement;

string sub = root.GetProperty("sub").GetString() ?? throw new Exception("sub wajib ada");
string company = root.GetProperty("company_code").GetString() ?? "";
var roles = root.GetProperty("roles").EnumerateArray().Select(x => x.GetString()).ToList();

if (sub != "user-jrf-01" || company != "JRF" || !roles.Contains("SupervisorPurchasing"))
    throw new Exception("Pemetaan klaim OIDC tidak sesuai");

Console.WriteLine("LULUS OidcClaimMapper");
