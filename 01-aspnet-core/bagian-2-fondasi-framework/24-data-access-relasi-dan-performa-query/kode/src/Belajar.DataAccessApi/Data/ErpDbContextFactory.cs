// File: src/Belajar.DataAccessApi/Data/ErpDbContextFactory.cs
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Design;
using Microsoft.Extensions.Configuration;

namespace Belajar.DataAccessApi.Data;

// Dipakai oleh tooling `dotnet ef` saat design time agar tidak bergantung pada startup WebApplication.
public sealed class ErpDbContextFactory : IDesignTimeDbContextFactory<ErpDbContext>
{
    public ErpDbContext CreateDbContext(string[] args)
    {
        // Sumber konfigurasi yang sama dengan aplikasi saat Development.
        var environment = Environment.GetEnvironmentVariable("ASPNETCORE_ENVIRONMENT") ?? "Development";
        var configuration = new ConfigurationBuilder()
            .SetBasePath(Directory.GetCurrentDirectory())
            .AddJsonFile("appsettings.json", optional: true)
            .AddJsonFile($"appsettings.{environment}.json", optional: true)
            .AddUserSecrets<ErpDbContextFactory>(optional: true)
            .AddEnvironmentVariables()
            .Build();

        var connectionString = configuration.GetConnectionString("ErpDb");
        if (string.IsNullOrWhiteSpace(connectionString))
        {
            // Nilai placeholder khusus untuk `dotnet ef migrations add/script` secara offline.
            connectionString = "Server=localhost,1433;Database=BelajarModul24_Design;TrustServerCertificate=True";
        }

        // Tanpa UseSeeding di sini, `dotnet ef database update` tidak memuat data awal.
        var optionsBuilder = new DbContextOptionsBuilder<ErpDbContext>();
        optionsBuilder.UseErpSqlServer(connectionString);

        return new ErpDbContext(optionsBuilder.Options);
    }
}
