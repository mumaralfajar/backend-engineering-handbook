using System.Diagnostics;

var companyFlags = new Dictionary<string, bool> { ["JRF"] = true, ["ROTAN"] = false };
Debug.Assert(IsEnabled(companyFlags, "JRF"));
Debug.Assert(!IsEnabled(companyFlags, "ROTAN"));
Console.WriteLine("LULUS: FeatureFlagEvaluator");

static bool IsEnabled(Dictionary<string, bool> flags, string company)
    => flags.GetValueOrDefault(company, false);
