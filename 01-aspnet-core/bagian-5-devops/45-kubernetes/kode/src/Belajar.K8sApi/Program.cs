var builder = WebApplication.CreateBuilder(args);
var app = builder.Build();

app.MapPost("/api/v1/k8s/validate", (K8sDeploymentSpec spec) =>
{
    List<string> errors = [];
    if (spec.LivenessPath != "/health/live") errors.Add("livenessProbe wajib ke /health/live");
    if (spec.ReadinessPath != "/health/ready") errors.Add("readinessProbe wajib ke /health/ready");
    if (spec.MaxUnavailable != 0) errors.Add("RollingUpdate wajib maxUnavailable = 0");
    if (!spec.HasResourceLimits || !spec.RunAsNonRoot) errors.Add("Wajib resource limits dan runAsNonRoot");
    if (spec.HpaMinReplicas < 2) errors.Add("HPA minimal 2 replika");

    return Results.Ok(new { Valid = errors.Count == 0, Errors = errors });
});

app.Run();

public sealed record K8sDeploymentSpec(
    string LivenessPath,
    string ReadinessPath,
    int MaxUnavailable,
    bool HasResourceLimits,
    bool RunAsNonRoot,
    int HpaMinReplicas);

public partial class Program;
