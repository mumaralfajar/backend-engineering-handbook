// File: src/Belajar.DataAccessApi/Data/DatabaseSetup.cs
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Diagnostics;

namespace Belajar.DataAccessApi.Data;

public static class DatabaseSetup
{
    public static void AddErpDatabase(this WebApplicationBuilder builder)
    {
        var connectionString = builder.Configuration.GetConnectionString("ErpDb");
        if (string.IsNullOrWhiteSpace(connectionString))
        {
            throw new InvalidOperationException(
                "ConnectionStrings:ErpDb wajib diisi lewat appsettings.Development.json, user-secrets, atau environment variable.");
        }

        builder.Services.AddDbContext<ErpDbContext>(options => options.UseErpSqlServer(connectionString));
    }

    // Satu tempat konfigurasi provider, dipakai aplikasi, design-time factory, dan test.
    public static DbContextOptionsBuilder UseErpSqlServer(
        this DbContextOptionsBuilder options,
        string connectionString) =>
        options
            .UseSqlServer(connectionString, sql => sql.EnableRetryOnFailure(maxRetryCount: 3))
            // Include dua koleksi tanpa memilih AsSingleQuery atau AsSplitQuery dibuat gagal.
            .ConfigureWarnings(w => w.Throw(RelationalEventId.MultipleCollectionIncludeWarning))
            .UseSeeding((context, _) => ErpSeedData.Seed(context))
            .UseAsyncSeeding((context, _, ct) => ErpSeedData.SeedAsync(context, ct));
}
