// File: src/Belajar.DiApi/Program.cs
using Belajar.DiApi.Modules;

var builder = WebApplication.CreateBuilder(args);

// Aktifkan validasi scope dan verifikasi graf dependensi secara penuh di semua environment.
builder.Host.UseDefaultServiceProvider(options =>
{
    options.ValidateScopes = true;
    options.ValidateOnBuild = true;
});

builder.Services.AddErpDiDemo();

var app = builder.Build();

app.MapGet("/api/v1/lifetimes", (
    SingletonTrace singleton,
    ScopedTrace scoped,
    TransientTrace transient,
    TraceInspector inspector) =>
    Results.Ok(inspector.Read(singleton, scoped, transient)));

app.MapGet("/api/v1/notify/email", (
    [FromKeyedServices("email")] INotificationChannel channel) =>
    Results.Ok(new { Channel = channel.ChannelName, Preview = channel.FormatMessage("PO disetujui") }));

app.MapGet("/api/v1/notify/whatsapp", (
    [FromKeyedServices("whatsapp")] INotificationChannel channel) =>
    Results.Ok(new { Channel = channel.ChannelName, Preview = channel.FormatMessage("PO disetujui") }));

app.MapGet("/api/v1/pricing/quote", (decimal amount, IPricingRule pricingRule) =>
    Results.Ok(new
    {
        GrossIdr = amount,
        NetIdr = pricingRule.CalculateNetTotal(amount)
    }));

app.Run();

public partial class Program;
