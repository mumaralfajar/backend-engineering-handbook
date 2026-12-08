// File: solusi/latihan-4/Latihan4.Api/Correlation.cs
using System.Buffers;

namespace Latihan4.Api;

public static class Correlation
{
    public const string HeaderName = "X-Correlation-Id";

    private static readonly SearchValues<char> Allowed = SearchValues.Create(
        "abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789-_.");

    public static bool IsValid(string value) =>
        value.Length is >= 8 and <= 64 && !value.AsSpan().ContainsAnyExcept(Allowed);
}

public sealed class CorrelationIdMiddleware(RequestDelegate next)
{
    public Task InvokeAsync(HttpContext context)
    {
        var incoming = context.Request.Headers[Correlation.HeaderName].ToString();
        var id = Correlation.IsValid(incoming) ? incoming : Guid.NewGuid().ToString("N");

        context.Items[Correlation.HeaderName] = id;
        context.Response.OnStarting(() =>
        {
            context.Response.Headers[Correlation.HeaderName] = id;
            return Task.CompletedTask;
        });

        return next(context);
    }
}

// IHttpContextAccessor, bukan service scoped: handler dari IHttpClientFactory
// hidup di DI scope yang terpisah dari scope request.
public sealed class CorrelationIdHandler(IHttpContextAccessor accessor) : DelegatingHandler
{
    protected override Task<HttpResponseMessage> SendAsync(
        HttpRequestMessage request, CancellationToken cancellationToken)
    {
        if (accessor.HttpContext?.Items[Correlation.HeaderName] is string id)
        {
            request.Headers.Remove(Correlation.HeaderName);
            request.Headers.Add(Correlation.HeaderName, id);
        }

        return base.SendAsync(request, cancellationToken);
    }
}
