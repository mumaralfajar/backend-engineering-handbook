// File: src/Belajar.PipelineApi/Observability/CorrelationIdMiddleware.cs
using Serilog.Context;

namespace Belajar.PipelineApi.Observability;

public sealed partial class CorrelationIdMiddleware(
    RequestDelegate next,
    ILogger<CorrelationIdMiddleware> logger)
{
    // Service scoped diterima lewat parameter InvokeAsync, bukan lewat constructor.
    public async Task InvokeAsync(HttpContext httpContext, CorrelationContext correlation)
    {
        var incoming = httpContext.Request.Headers[CorrelationId.HeaderName];
        var accepted = incoming.Count == 1 && CorrelationId.IsValid(incoming[0]);
        var correlationId = accepted ? incoming[0]! : CorrelationId.NewId();

        correlation.Set(correlationId);

        // OnStarting berjalan tepat sebelum header dikirim, jadi header tetap ada
        // walaupun exception handler membersihkan response di tengah jalan.
        httpContext.Response.OnStarting(() =>
        {
            httpContext.Response.Headers[CorrelationId.HeaderName] = correlationId;
            return Task.CompletedTask;
        });

        using (LogContext.PushProperty("CorrelationId", correlationId))
        {
            if (!accepted && incoming.Count > 0)
            {
                // Nilai yang ditolak tidak ditulis ulang ke log, cukup panjangnya.
                LogRejectedCorrelationId(logger, incoming.ToString().Length);
            }

            await next(httpContext);
        }
    }

    [LoggerMessage(
        Level = LogLevel.Warning,
        Message = "Header X-Correlation-Id dari client ditolak (panjang {RejectedLength}).")]
    private static partial void LogRejectedCorrelationId(ILogger logger, int rejectedLength);
}
