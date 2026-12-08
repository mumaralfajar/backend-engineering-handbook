// File: src/Belajar.RestApi/Program.cs
using System.Text.Json.Serialization;
using Asp.Versioning;
using Belajar.RestApi.Domain;
using Belajar.RestApi.Endpoints;
using Microsoft.Extensions.DependencyInjection.Extensions;

var builder = WebApplication.CreateBuilder(args);

builder.Services.ConfigureHttpJsonOptions(options =>
{
    options.SerializerOptions.Converters.Add(new JsonStringEnumConverter());
    options.SerializerOptions.DefaultIgnoreCondition = JsonIgnoreCondition.WhenWritingNull;
});

builder.Services.AddApiVersioning(options =>
{
    options.DefaultApiVersion = new ApiVersion(1, 0);
    options.AssumeDefaultVersionWhenUnspecified = false;
    options.ReportApiVersions = true;
    options.ApiVersionReader = new UrlSegmentApiVersionReader();
});

builder.Services.AddSingleton<ProductCatalog>();
builder.Services.TryAddSingleton(TimeProvider.System);

var app = builder.Build();
app.MapProductEndpoints();

app.Run();

public partial class Program;
