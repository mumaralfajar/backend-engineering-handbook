// File: solusi/latihan-4/Latihan4.Api/Program.cs
using Microsoft.Data.SqlClient;
using Microsoft.EntityFrameworkCore;

var builder = WebApplication.CreateBuilder(args);

var conn = builder.Configuration.GetConnectionString("ErpDb");
if (string.IsNullOrWhiteSpace(conn))
{
    throw new InvalidOperationException(
        "ConnectionStrings:ErpDb wajib diisi, misalnya lewat environment variable ConnectionStrings__ErpDb.");
}

builder.Services.AddProblemDetails();
builder.Services.AddDbContext<Latihan4DbContext>(options => options.UseSqlServer(conn));

var app = builder.Build();
app.UseExceptionHandler(new ExceptionHandlerOptions
{
    StatusCodeSelector = exception => exception is BadHttpRequestException badRequest
        ? badRequest.StatusCode
        : StatusCodes.Status500InternalServerError,
});
app.UseStatusCodePages();

if (app.Environment.IsDevelopment())
{
    // Penyederhanaan latihan: buat schema saat startup. Aplikasi sungguhan memakai migration.
    await using var scope = app.Services.CreateAsyncScope();
    await scope.ServiceProvider.GetRequiredService<Latihan4DbContext>().Database.EnsureCreatedAsync();
}

var warehouses = app.MapGroup("/api/v1/warehouses");

warehouses.MapGet("/", async (Latihan4DbContext db, CancellationToken ct) =>
    TypedResults.Ok(await db.Warehouses.AsNoTracking().OrderBy(w => w.Code).ToListAsync(ct)));

warehouses.MapGet("/{code}", async Task<IResult> (string code, Latihan4DbContext db, CancellationToken ct) =>
{
    var normalized = code.Trim().ToUpperInvariant();
    var warehouse = await db.Warehouses.AsNoTracking().FirstOrDefaultAsync(w => w.Code == normalized, ct);
    return warehouse is null ? TypedResults.NotFound() : TypedResults.Ok(warehouse);
});

warehouses.MapPost("/", async Task<IResult> (
    CreateWarehouseRequest req, Latihan4DbContext db, CancellationToken ct) =>
{
    var errors = WarehouseRules.Validate(req.Name, req.City, req.CapacityM3);
    WarehouseRules.ValidateCode(errors, req.Code);
    if (errors.Count > 0)
    {
        return TypedResults.ValidationProblem(errors);
    }

    var warehouse = new Warehouse(req.Code!, req.Name!, req.City!, req.CapacityM3!.Value);
    db.Warehouses.Add(warehouse);

    try
    {
        await db.SaveChangesAsync(ct);
    }
    catch (DbUpdateException ex) when (ex.InnerException is SqlException sqlEx && sqlEx.Number is 2601 or 2627)
    {
        return TypedResults.Problem(
            title: $"Kode gudang {warehouse.Code} sudah terdaftar.",
            statusCode: StatusCodes.Status409Conflict);
    }

    return TypedResults.Created($"/api/v1/warehouses/{warehouse.Code}", warehouse);
});

warehouses.MapPut("/{code}", async Task<IResult> (
    string code, UpdateWarehouseRequest req, Latihan4DbContext db, CancellationToken ct) =>
{
    var errors = WarehouseRules.Validate(req.Name, req.City, req.CapacityM3);
    if (errors.Count > 0)
    {
        return TypedResults.ValidationProblem(errors);
    }

    var normalized = code.Trim().ToUpperInvariant();
    var warehouse = await db.Warehouses.FirstOrDefaultAsync(w => w.Code == normalized, ct);
    if (warehouse is null)
    {
        return TypedResults.NotFound();
    }

    warehouse.Update(req.Name!, req.City!, req.CapacityM3!.Value);
    try
    {
        await db.SaveChangesAsync(ct);
    }
    catch (DbUpdateConcurrencyException)
    {
        // Tanpa concurrency token, UPDATE mengenai 0 baris hanya bila barisnya sudah dihapus.
        return TypedResults.NotFound();
    }

    return TypedResults.Ok(warehouse);
});

warehouses.MapDelete("/{code}", async Task<IResult> (string code, Latihan4DbContext db, CancellationToken ct) =>
{
    var normalized = code.Trim().ToUpperInvariant();
    // Satu perintah DELETE: tidak ada celah antara "cek ada" dan "hapus".
    var deleted = await db.Warehouses.Where(w => w.Code == normalized).ExecuteDeleteAsync(ct);
    return deleted == 0 ? TypedResults.NotFound() : TypedResults.NoContent();
});

app.Run();

public static class WarehouseRules
{
    private const decimal MaxCapacity = 99_999_999_999_999.9999m; // decimal(18,4)

    // Aturan yang sama dipakai POST dan PUT.
    public static Dictionary<string, string[]> Validate(string? name, string? city, decimal? capacityM3)
    {
        var errors = new Dictionary<string, string[]>();
        ValidateText(errors, "name", name, 120);
        ValidateText(errors, "city", city, 80);
        if (capacityM3 is not { } capacity || capacity < 0 || capacity > MaxCapacity
            || decimal.Round(capacity, 4) != capacity)
        {
            errors["capacityM3"] = ["Wajib diisi, tidak negatif, maksimal 4 angka di belakang koma."];
        }

        return errors;
    }

    // Kode menjadi segmen URL dan isi header Location, jadi karakternya dibatasi.
    public static void ValidateCode(Dictionary<string, string[]> errors, string? value)
    {
        ValidateText(errors, "code", value, 24);
        var code = value?.Trim();
        if (!string.IsNullOrEmpty(code)
            && (!char.IsAsciiLetterOrDigit(code[0])
                || !code.All(c => char.IsAsciiLetterOrDigit(c) || c is '.' or '_' or '-')))
        {
            errors["code"] = ["Diawali huruf atau angka, lalu hanya huruf A-Z, angka, titik, '_', atau '-'."];
        }
    }

    public static void ValidateText(Dictionary<string, string[]> errors, string field, string? value, int maxLength)
    {
        if (string.IsNullOrWhiteSpace(value) || value.Trim().Length > maxLength)
        {
            errors[field] = [$"Wajib diisi, maksimal {maxLength} karakter."];
        }
    }
}

public sealed class Warehouse
{
    private Warehouse() { }

    public Warehouse(string code, string name, string city, decimal capacityM3)
    {
        Id = Guid.CreateVersion7();
        Code = code.Trim().ToUpperInvariant();
        Name = name.Trim();
        City = city.Trim();
        CapacityM3 = capacityM3;
    }

    public Guid Id { get; private set; }
    public string Code { get; private set; } = "";
    public string Name { get; private set; } = "";
    public string City { get; private set; } = "";
    public decimal CapacityM3 { get; private set; }

    public void Update(string name, string city, decimal capacityM3)
    {
        Name = name.Trim();
        City = city.Trim();
        CapacityM3 = capacityM3;
    }
}

public sealed record CreateWarehouseRequest(string? Code, string? Name, string? City, decimal? CapacityM3);
public sealed record UpdateWarehouseRequest(string? Name, string? City, decimal? CapacityM3);

public sealed class Latihan4DbContext(DbContextOptions<Latihan4DbContext> options) : DbContext(options)
{
    public DbSet<Warehouse> Warehouses => Set<Warehouse>();

    protected override void OnModelCreating(ModelBuilder modelBuilder)
    {
        modelBuilder.Entity<Warehouse>(builder =>
        {
            builder.ToTable("Warehouses", table =>
                table.HasCheckConstraint("CK_Warehouses_CapacityM3_NonNegative", "[CapacityM3] >= 0"));
            builder.HasKey(x => x.Id);
            builder.Property(x => x.Id).ValueGeneratedNever();
            builder.Property(x => x.Code).HasMaxLength(24).IsRequired();
            builder.HasIndex(x => x.Code).IsUnique();
            builder.Property(x => x.Name).HasMaxLength(120).IsRequired();
            builder.Property(x => x.City).HasMaxLength(80).IsRequired();
            builder.Property(x => x.CapacityM3).HasPrecision(18, 4);
        });
    }
}

public partial class Program;
