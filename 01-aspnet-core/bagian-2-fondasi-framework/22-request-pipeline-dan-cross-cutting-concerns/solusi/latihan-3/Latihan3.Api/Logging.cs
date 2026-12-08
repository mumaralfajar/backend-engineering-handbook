// File: solusi/latihan-3/Latihan3.Api/Logging.cs
using Microsoft.AspNetCore.HttpLogging;

namespace Latihan3.Api;

public sealed record SupplierContact(string SupplierCode, string PicName, string PicPhone);

public sealed record StockCount(string ItemCode, decimal Quantity);

public sealed class SkipHealthInterceptor : IHttpLoggingInterceptor
{
    public ValueTask OnRequestAsync(HttpLoggingInterceptorContext logContext)
    {
        if (logContext.HttpContext.Request.Path.StartsWithSegments("/health"))
        {
            logContext.LoggingFields = HttpLoggingFields.None;
        }

        return ValueTask.CompletedTask;
    }

    public ValueTask OnResponseAsync(HttpLoggingInterceptorContext logContext) => ValueTask.CompletedTask;
}
