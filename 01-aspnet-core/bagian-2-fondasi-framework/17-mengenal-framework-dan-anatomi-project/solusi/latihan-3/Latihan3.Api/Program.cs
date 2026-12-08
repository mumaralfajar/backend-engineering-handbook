// File: solusi/latihan-3/Latihan3.Api/Program.cs
using Microsoft.AspNetCore.HttpOverrides;
using Microsoft.AspNetCore.Server.Kestrel.Core;
using Microsoft.Extensions.Options;

var builder = WebApplication.CreateBuilder(args);

builder.WebHost.ConfigureKestrel(options =>
{
    options.AddServerHeader = false;
    options.Limits.MaxRequestBodySize = 64 * 1024;
});

builder.Services.Configure<ForwardedHeadersOptions>(options =>
{
    options.ForwardedHeaders = ForwardedHeaders.XForwardedFor | ForwardedHeaders.XForwardedProto;
});

var app = builder.Build();
app.UseForwardedHeaders();

app.MapGet("/api/v1/kestrel-policy", (IOptions<KestrelServerOptions> options) => Results.Ok(new
{
    AddServerHeader = options.Value.AddServerHeader,
    MaxRequestBodySize = options.Value.Limits.MaxRequestBodySize
}));

app.Run();

public partial class Program;
