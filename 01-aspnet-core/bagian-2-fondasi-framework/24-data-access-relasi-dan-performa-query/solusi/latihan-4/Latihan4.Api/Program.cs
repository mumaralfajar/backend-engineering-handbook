// File: solusi/latihan-4/Latihan4.Api/Program.cs
using System.Globalization;
using Latihan4.Api;
using Microsoft.EntityFrameworkCore;

var builder = WebApplication.CreateBuilder(args);
builder.Services.AddProblemDetails();
builder.Services.AddDbContext<Latihan4DbContext>((services, options) =>
{
    var connectionString = services.GetRequiredService<IConfiguration>().GetConnectionString("Latihan4");
    if (string.IsNullOrWhiteSpace(connectionString))
    {
        throw new InvalidOperationException("ConnectionStrings:Latihan4 belum diisi.");
    }

    options.UseSqlServer(connectionString);
});

var app = builder.Build();
if (app.Environment.IsDevelopment())
{
    using var scope = app.Services.CreateScope();
    await DemoData.EnsureAsync(scope.ServiceProvider.GetRequiredService<Latihan4DbContext>());
}

app.UseExceptionHandler();
app.UseStatusCodePages();

app.MapGet("/api/v1/items/{code}/material-requirements", async (
    string code, string? quantity, Latihan4DbContext db, CancellationToken cancellationToken) =>
{
    // Parameter diterima sebagai string agar semua kesalahan dijawab dengan bentuk yang sama.
    var wanted = 1m;
    if (quantity is not null
        && (!decimal.TryParse(quantity, NumberStyles.AllowDecimalPoint, CultureInfo.InvariantCulture, out wanted)
            || wanted <= 0 || wanted > 1_000_000 || decimal.Round(wanted, 4) != wanted))
    {
        return Results.ValidationProblem(new Dictionary<string, string[]>
        {
            ["quantity"] = ["Angka lebih besar dari 0, maksimal 1000000, paling banyak 4 desimal."],
        });
    }

    var normalized = code.Trim().ToUpperInvariant();
    var item = await db.Items.AsNoTracking()
        .Where(i => i.Code == normalized
            && db.BomComponents.Any(c => c.ParentItemId == i.Id))
        .Select(i => new { i.Id, i.Code })
        .SingleOrDefaultAsync(cancellationToken);
    if (item is null)
    {
        return Results.Problem(statusCode: StatusCodes.Status404NotFound, title: "Item dengan BOM tidak ditemukan.");
    }

    try
    {
        var materials = await BomExplosion.ExplodeAsync(db, item.Id, wanted, cancellationToken);
        return Results.Ok(new { item.Code, Quantity = wanted, Materials = materials });
    }
    catch (BomNotExplodableException exception)
    {
        return Results.Problem(statusCode: StatusCodes.Status422UnprocessableEntity, title: exception.Message);
    }
});

app.Run();
