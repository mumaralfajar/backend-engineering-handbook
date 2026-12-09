// File: tests/Belajar.DataAccessApi.Tests/TestDatabaseFixture.cs
using Belajar.DataAccessApi.Data;
using Microsoft.Data.SqlClient;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Diagnostics;
using Xunit;

namespace Belajar.DataAccessApi.Tests;

// Setiap class test mendapat database unik di SQL Server lalu menghapusnya di akhir,
// sehingga class test berjalan paralel tanpa saling mengotori data.
public sealed class TestDatabaseFixture : IAsyncLifetime
{
    public string ConnectionString { get; private set; } = "";

    public async Task InitializeAsync()
    {
        var baseConnection = Environment.GetEnvironmentVariable("ConnectionStrings__ErpDb");
        if (string.IsNullOrWhiteSpace(baseConnection))
        {
            baseConnection =
                "Server=localhost,1433;Database=master;User Id=sa;Password=Belajar#Sql2025;TrustServerCertificate=True";
        }

        var builder = new SqlConnectionStringBuilder(baseConnection)
        {
            InitialCatalog = $"BelajarModul24_Test_{Guid.NewGuid():N}"[..32],
        };
        ConnectionString = builder.ConnectionString;

        await using var db = CreateDbContext();
        await db.Database.MigrateAsync();
    }

    public ErpDbContext CreateDbContext(params IInterceptor[] interceptors)
    {
        // Konfigurasi yang sama persis dengan aplikasi dan design-time factory.
        var optionsBuilder = new DbContextOptionsBuilder<ErpDbContext>();
        optionsBuilder.UseErpSqlServer(ConnectionString);

        if (interceptors.Length > 0)
        {
            optionsBuilder.AddInterceptors(interceptors);
        }

        return new ErpDbContext(optionsBuilder.Options);
    }

    public async Task DisposeAsync()
    {
        if (string.IsNullOrWhiteSpace(ConnectionString))
        {
            return;
        }

        await using var db = CreateDbContext();
        await db.Database.EnsureDeletedAsync();
    }
}
