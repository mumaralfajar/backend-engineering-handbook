using Asp.Versioning;

var builder = WebApplication.CreateBuilder(args);

builder.Services.AddApiVersioning(options =>
{
    options.DefaultApiVersion = new ApiVersion(1, 0);
    options.ReportApiVersions = true;
    options.ApiVersionReader = ApiVersionReader.Combine(
        new UrlSegmentApiVersionReader(),
        new HeaderApiVersionReader("X-Api-Version"));
});

var app = builder.Build();
var orders = app.NewVersionedApi("Orders");

var urlV1 = orders.MapGroup("/api/v{version:apiVersion}/orders").HasDeprecatedApiVersion(new ApiVersion(1, 0));
urlV1.MapGet("/", () => Results.Ok(new { version = "1.0", totalIdr = 2500000m }));

var urlV2 = orders.MapGroup("/api/v{version:apiVersion}/orders").HasApiVersion(new ApiVersion(2, 0));
urlV2.MapGet("/", () => Results.Ok(new { version = "2.0", pricing = new { totalIdr = 2500000m, currency = "IDR" } }));

var headerGroup = orders.MapGroup("/api/orders")
    .HasDeprecatedApiVersion(new ApiVersion(1, 0))
    .HasApiVersion(new ApiVersion(2, 0));
headerGroup.MapGet("/", () => Results.Ok(new { version = "1.0", totalIdr = 2500000m })).MapToApiVersion(new ApiVersion(1, 0));
headerGroup.MapGet("/", () => Results.Ok(new { version = "2.0", pricing = new { totalIdr = 2500000m, currency = "IDR" } })).MapToApiVersion(new ApiVersion(2, 0));

app.Run();

public partial class Program;
