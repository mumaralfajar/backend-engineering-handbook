// File: solusi/latihan-3/Latihan3.Api/Program.cs
using Latihan3.Api;
using Microsoft.AspNetCore.HttpLogging;

var builder = WebApplication.CreateBuilder(args);

builder.Services.AddHttpLogging(options =>
{
    // Deny-by-default: tanpa header, query, dan body.
    options.LoggingFields = HttpLoggingFields.RequestMethod
        | HttpLoggingFields.RequestPath
        | HttpLoggingFields.ResponseStatusCode
        | HttpLoggingFields.Duration;
    options.CombineLogs = true;
});
builder.Services.AddHttpLoggingInterceptor<SkipHealthInterceptor>();

var app = builder.Build();

app.UseHttpLogging();

app.MapGet("/health", () => TypedResults.Ok());

// Memuat data pribadi kontak PIC: ikut pengaturan global, body tidak dicatat.
app.MapPost("/api/v1/supplier-contacts", (SupplierContact contact) => TypedResults.Accepted((string?)null));

// Opt-in per endpoint, dengan batas ukuran. Yang dicatat adalah byte kiriman client, BUKAN record
// StockCount: field tambahan apa pun ikut tercatat. Kontrak endpoint tidak melindungi log.
app.MapPost("/api/v1/stock-counts", (StockCount count) => TypedResults.Accepted((string?)null))
    .WithHttpLogging(
        HttpLoggingFields.RequestMethod | HttpLoggingFields.RequestPath
            | HttpLoggingFields.ResponseStatusCode | HttpLoggingFields.Duration
            | HttpLoggingFields.RequestBody,
        requestBodyLogLimit: 512);

app.Run();

public partial class Program;
