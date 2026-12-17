using System.Text.RegularExpressions;

namespace MiniErp.Api;

public sealed class ErpM4DevopsOpsService
{
    public bool DbReachable { get; set; } = true;
    private int _confirmedSoCount;

    private readonly Dictionary<string, bool> _featureFlags = new(StringComparer.OrdinalIgnoreCase)
    {
        ["mrp-v2"] = true,
        ["coretax-auto-submit"] = false
    };

    public string ExtractTraceId(string? traceparent)
    {
        if (!string.IsNullOrWhiteSpace(traceparent))
        {
            var parts = traceparent.Split('-');
            if (parts.Length >= 2 && Regex.IsMatch(parts[1], "^[0-9a-fA-F]{32}$"))
            {
                return parts[1];
            }
        }
        return Guid.NewGuid().ToString("N");
    }

    public object TraceConfirmSo(string traceId, string soNumber)
    {
        Interlocked.Increment(ref _confirmedSoCount);
        return new
        {
            traceId,
            soNumber,
            spans = new[] { "yarp", "minierp-monolith", "inventory-service", "database", "broker" }
        };
    }

    public string FormatPrometheusMetrics()
        => $"""
           # HELP minierp_sales_orders_confirmed_total Total SO terkonfirmasi
           # TYPE minierp_sales_orders_confirmed_total counter
           minierp_sales_orders_confirmed_total {_confirmedSoCount}
           """;

    public object CheckExpandContract(string sql)
    {
        bool destructive = Regex.IsMatch(sql, @"\b(DROP\s+COLUMN|RENAME\s+COLUMN)\b", RegexOptions.IgnoreCase);
        return new { safe = !destructive };
    }

    public object GetFlag(string key) => new { key, enabled = _featureFlags.GetValueOrDefault(key, false) };

    public object VerifyM4Artifacts()
    {
        string? kodeDir = FindParentContaining(AppContext.BaseDirectory, "Dockerfile");
        if (kodeDir is null) return new { allExist = false };

        string capstoneDir = Directory.GetParent(kodeDir)!.FullName;
        string df = Path.Combine(kodeDir, "Dockerfile");
        string di = Path.Combine(kodeDir, ".dockerignore");
        string helm = Path.Combine(capstoneDir, "deploy", "helm", "minierp", "values.yaml");
        string bicep = Path.Combine(capstoneDir, "deploy", "bicep", "main.bicep");
        string runbook = Path.Combine(capstoneDir, "docs", "runbook", "m4-insiden-dan-restore.md");

        bool allExist = new[] { df, di, helm, bicep, runbook }.All(File.Exists);
        string dfText = File.Exists(df) ? File.ReadAllText(df) : "";
        string helmText = File.Exists(helm) ? File.ReadAllText(helm) : "";
        string bicepText = File.Exists(bicep) ? File.ReadAllText(bicep) : "";

        return new
        {
            allExist,
            dockerChiseledNonRoot = dfText.Contains("noble-chiseled", StringComparison.Ordinal) && dfText.Contains("USER $APP_UID", StringComparison.Ordinal),
            helmHasRollingUpdateAndProbes = helmText.Contains("maxUnavailable: 0", StringComparison.Ordinal) && helmText.Contains("/health/ready", StringComparison.Ordinal),
            bicepHasManagedIdentity = bicepText.Contains("SystemAssigned", StringComparison.Ordinal)
        };
    }

    private static string? FindParentContaining(string start, string fileName)
    {
        var cur = new DirectoryInfo(start);
        while (cur is not null)
        {
            if (File.Exists(Path.Combine(cur.FullName, fileName))) return cur.FullName;
            cur = cur.Parent;
        }
        return null;
    }
}
