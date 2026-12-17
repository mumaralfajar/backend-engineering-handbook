using System.Diagnostics;

Debug.Assert(IsSecureValues("runAsNonRoot: true\ndigest: sha256:abc"));
Debug.Assert(!IsSecureValues("runAsNonRoot: false\ntag: latest"));
Console.WriteLine("LULUS: HelmChartSecurityLint");

static bool IsSecureValues(string valuesYaml)
    => valuesYaml.Contains("runAsNonRoot: true", StringComparison.Ordinal)
    && valuesYaml.Contains("sha256:", StringComparison.Ordinal);
