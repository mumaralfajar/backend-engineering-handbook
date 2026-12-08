// File: src/Belajar.ValidationApi/ErrorHandling/GlobalExceptionHandler.cs
using Belajar.ValidationApi.Domain;
using Microsoft.AspNetCore.Diagnostics;
using Microsoft.AspNetCore.Mvc;

namespace Belajar.ValidationApi.ErrorHandling;

public sealed class DomainExceptionHandler(IProblemDetailsService problemDetailsService) : IExceptionHandler
{
    public async ValueTask<bool> TryHandleAsync(
        HttpContext httpContext,
        Exception exception,
        CancellationToken cancellationToken)
    {
        if (exception is not ManufacturingDomainException domainEx)
        {
            return false;
        }

        var (statusCode, title, type) = domainEx switch
        {
            DomainNotFoundException => (
                StatusCodes.Status404NotFound,
                "Resource tidak ditemukan",
                "https://errors.jatirekaan.id/not-found"),
            DomainConflictException => (
                StatusCodes.Status409Conflict,
                "Konflik data unik",
                "https://errors.jatirekaan.id/conflict"),
            BusinessRuleViolationException => (
                StatusCodes.Status422UnprocessableEntity,
                "Pelanggaran aturan bisnis manufaktur",
                "https://errors.jatirekaan.id/business-rule"),
            _ => (
                StatusCodes.Status400BadRequest,
                "Permintaan domain tidak valid",
                "https://errors.jatirekaan.id/bad-request")
        };

        httpContext.Response.StatusCode = statusCode;
        var problem = new ProblemDetails
        {
            Status = statusCode,
            Title = title,
            Detail = domainEx.Message,
            Type = type,
            Extensions =
            {
                ["errorCode"] = domainEx.ErrorCode
            }
        };

        return await problemDetailsService.TryWriteAsync(new ProblemDetailsContext
        {
            HttpContext = httpContext,
            Exception = exception,
            ProblemDetails = problem
        });
    }
}

public sealed class FallbackExceptionHandler(
    IProblemDetailsService problemDetailsService,
    ILogger<FallbackExceptionHandler> logger) : IExceptionHandler
{
    public async ValueTask<bool> TryHandleAsync(
        HttpContext httpContext,
        Exception exception,
        CancellationToken cancellationToken)
    {
        logger.LogError(
            exception,
            "Terjadi error tak terduga saat memproses {Method} {Path}.",
            httpContext.Request.Method,
            httpContext.Request.Path);

        httpContext.Response.StatusCode = StatusCodes.Status500InternalServerError;

        // Pesan internal dan stack trace sengaja tidak dikirim ke klien demi keamanan.
        var problem = new ProblemDetails
        {
            Status = StatusCodes.Status500InternalServerError,
            Title = "Kesalahan internal server",
            Detail = "Terjadi kegagalan tak terduga pada sistem ERP. Gunakan traceId saat menghubungi tim operasi.",
            Type = "https://errors.jatirekaan.id/internal-error"
        };

        return await problemDetailsService.TryWriteAsync(new ProblemDetailsContext
        {
            HttpContext = httpContext,
            Exception = exception,
            ProblemDetails = problem
        });
    }
}
