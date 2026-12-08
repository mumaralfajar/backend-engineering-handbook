// File: solusi/latihan-4/Latihan4.Api/Program.cs
using Latihan4.Api;

var builder = WebApplication.CreateBuilder(args);

builder.Services.AddHttpContextAccessor();
builder.Services.AddTransient<CorrelationIdHandler>();
builder.Services
    .AddHttpClient("ekspedisi", client => client.BaseAddress = new Uri("https://ekspedisi.test/"))
    .AddHttpMessageHandler<CorrelationIdHandler>();

var app = builder.Build();

app.UseMiddleware<CorrelationIdMiddleware>();

app.MapPost("/api/v1/deliveries/{number}/book", async (
    string number, IHttpClientFactory clients, CancellationToken cancellationToken) =>
{
    var client = clients.CreateClient("ekspedisi");
    using var response = await client.PostAsync($"bookings/{number}", null, cancellationToken);
    response.EnsureSuccessStatusCode();
    return TypedResults.Accepted((string?)null);
});

app.Run();

public partial class Program;
