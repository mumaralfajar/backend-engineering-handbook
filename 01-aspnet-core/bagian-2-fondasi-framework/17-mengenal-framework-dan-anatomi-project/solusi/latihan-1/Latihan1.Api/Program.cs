// File: solusi/latihan-1/Latihan1.Api/Program.cs
var builder = WebApplication.CreateBuilder(args);
var app = builder.Build();

WarehouseDto[] gudang =
[
    new("JPR-BB", "Gudang Bahan Baku Jepara", false),
    new("SBY-DIST", "Gudang Distribusi Surabaya", true)
];

app.MapGet("/api/v1/warehouses", () => Results.Ok(gudang));

app.MapGet("/api/v1/warehouses/{code}", (string code) =>
{
    var ditemukan = gudang.FirstOrDefault(w =>
        string.Equals(w.Code, code, StringComparison.OrdinalIgnoreCase));

    return ditemukan is not null
        ? Results.Ok(ditemukan)
        : Results.NotFound(new { Error = $"Gudang '{code}' tidak ditemukan." });
});

app.Run();

public sealed record WarehouseDto(string Code, string Name, bool IsLegacyManaged);
public partial class Program;
