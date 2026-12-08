// File: src/Belajar.ValidationApi/Program.cs
using System.Diagnostics;
using Belajar.ValidationApi.Domain;
using Belajar.ValidationApi.Endpoints;
using Belajar.ValidationApi.ErrorHandling;
using FluentValidation;
using Scalar.AspNetCore;

var builder = WebApplication.CreateBuilder(args);

builder.Services.AddSingleton(TimeProvider.System);
builder.Services.AddSingleton<ManufacturingStore>();

builder.Services.AddValidation();
builder.Services.AddValidatorsFromAssemblyContaining<Program>();

builder.Services.AddProblemDetails(options =>
{
    options.CustomizeProblemDetails = context =>
    {
        context.ProblemDetails.Instance ??=
            $"{context.HttpContext.Request.Method} {context.HttpContext.Request.Path}";
        context.ProblemDetails.Extensions["traceId"] =
            Activity.Current?.Id ?? context.HttpContext.TraceIdentifier;
    };
});

builder.Services.AddExceptionHandler<DomainExceptionHandler>();
builder.Services.AddExceptionHandler<FallbackExceptionHandler>();

builder.Services.AddOpenApi(options =>
{
    options.AddDocumentTransformer((document, _, _) =>
    {
        document.Info.Title = "PT Jati Rekaan Furnitama — ERP Validation & Catalog API";
        document.Info.Version = "v1";
        document.Info.Description =
            "Kontrak API validasi input, error RFC 9457 ProblemDetails, dan dokumentasi OpenAPI + Scalar.";
        return Task.CompletedTask;
    });
});

var app = builder.Build();

app.UseExceptionHandler();
app.UseStatusCodePages();

if (app.Environment.IsDevelopment())
{
    app.MapOpenApi();
    app.MapScalarApiReference();
}

app.MapManufacturingApi();

app.Run();

public partial class Program;
