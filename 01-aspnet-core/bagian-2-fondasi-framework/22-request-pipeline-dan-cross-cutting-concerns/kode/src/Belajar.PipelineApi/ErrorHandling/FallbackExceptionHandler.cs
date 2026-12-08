// File: src/Belajar.PipelineApi/ErrorHandling/FallbackExceptionHandler.cs
using Microsoft.AspNetCore.Diagnostics;

namespace Belajar.PipelineApi.ErrorHandling;

public sealed partial class FallbackExceptionHandler(
    IProblemDetailsService problemDetails,
    ILogger<FallbackExceptionHandler> logger) : IExceptionHandler
{
    public async ValueTask<bool> TryHandleAsync(
        HttpContext httpContext,
        Exception exception,
        CancellationToken cancellationToken)
    {
        // Request yang rusak adalah kesalahan client. Di Development, Minimal API
        // melemparnya sebagai exception, jadi status aslinya harus dipertahankan.
        if (exception is BadHttpRequestException badRequest)
        {
            LogBadRequest(logger, badRequest.StatusCode);
            httpContext.Response.StatusCode = badRequest.StatusCode;
            await problemDetails.TryWriteAsync(new ProblemDetailsContext
            {
                HttpContext = httpContext,
                ProblemDetails =
                {
                    Status = badRequest.StatusCode,
                    Title = "Request tidak dapat diproses."
                }
            });
            return true;
        }

        // Sejak .NET 10, exception yang ditangani IExceptionHandler tidak lagi
        // dicatat otomatis oleh middleware. Kita wajib mencatatnya sendiri.
        LogUnhandledException(logger, exception);

        httpContext.Response.StatusCode = StatusCodes.Status500InternalServerError;

        await problemDetails.TryWriteAsync(new ProblemDetailsContext
        {
            HttpContext = httpContext,
            ProblemDetails =
            {
                Status = StatusCodes.Status500InternalServerError,
                Title = "Terjadi kesalahan di server.",
                Detail = "Sertakan correlationId saat melapor ke tim IT."
            }
        });

        // Tetap true walau body tidak tertulis (Accept bukan JSON). Bila false,
        // middleware menganggapnya belum ditangani dan mencatatnya sekali lagi.
        return true;
    }

    [LoggerMessage(Level = LogLevel.Error, Message = "Exception tak tertangani.")]
    private static partial void LogUnhandledException(ILogger logger, Exception exception);

    // Tanpa object exception: pesannya bisa memuat potongan input dari client.
    [LoggerMessage(Level = LogLevel.Warning, Message = "Request ditolak dengan status {StatusCode}.")]
    private static partial void LogBadRequest(ILogger logger, int statusCode);
}
