// File: src/Belajar.PipelineApi/Security/CorsSetup.cs
using Belajar.PipelineApi.Filters;
using Belajar.PipelineApi.Observability;

namespace Belajar.PipelineApi.Security;

public static class CorsSetup
{
    public const string PolicyName = "erp-web";

    public static void AddErpCors(this WebApplicationBuilder builder)
    {
        var origins = builder.Configuration.GetSection("Cors:AllowedOrigins").Get<string[]>() ?? [];

        builder.Services.AddCors(options => options.AddPolicy(PolicyName, policy => policy
            .WithOrigins(origins) // daftar eksplisit, tanpa garis miring di akhir
            .WithMethods("GET", "POST")
            .WithHeaders("Content-Type", CorrelationId.HeaderName, ActorHeader.Name)
            // Tanpa ini JavaScript di browser tidak bisa membaca header correlation ID.
            .WithExposedHeaders(CorrelationId.HeaderName)));
    }
}
