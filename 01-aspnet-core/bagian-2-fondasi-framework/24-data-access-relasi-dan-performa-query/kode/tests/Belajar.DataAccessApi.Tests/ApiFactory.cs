// File: tests/Belajar.DataAccessApi.Tests/ApiFactory.cs
using Belajar.DataAccessApi.Data;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.AspNetCore.TestHost;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Diagnostics;
using Microsoft.Extensions.DependencyInjection;

namespace Belajar.DataAccessApi.Tests;

public sealed class FixedClock(DateTimeOffset now) : TimeProvider
{
    public override DateTimeOffset GetUtcNow() => now;
}

public static class ApiFactory
{
    public static WebApplicationFactory<Program> Create(
        TestDatabaseFixture fixture, TimeProvider? clock = null, params IInterceptor[] interceptors) =>
        new WebApplicationFactory<Program>().WithWebHostBuilder(builder =>
        {
            builder.UseSetting("ConnectionStrings:ErpDb", fixture.ConnectionString);
            builder.ConfigureTestServices(services =>
            {
                if (clock is not null)
                {
                    services.AddSingleton(clock);
                }

                if (interceptors.Length > 0)
                {
                    services.ConfigureDbContext<ErpDbContext>(options => options.AddInterceptors(interceptors));
                }
            });
        });
}
