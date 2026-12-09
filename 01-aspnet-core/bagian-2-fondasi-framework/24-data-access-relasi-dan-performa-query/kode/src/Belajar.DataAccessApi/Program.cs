// File: src/Belajar.DataAccessApi/Program.cs
using Belajar.DataAccessApi.Data;
using Belajar.DataAccessApi.Endpoints;

var builder = WebApplication.CreateBuilder(args);

builder.Services.AddProblemDetails();
builder.Services.AddSingleton(TimeProvider.System);
builder.AddErpDatabase();

var app = builder.Build();

// Di Development, Minimal API melempar BadHttpRequestException untuk body rusak. Pertahankan status 4xx-nya.
app.UseExceptionHandler(new ExceptionHandlerOptions
{
    StatusCodeSelector = exception => exception is BadHttpRequestException badRequest
        ? badRequest.StatusCode
        : StatusCodes.Status500InternalServerError,
});
app.UseStatusCodePages();
app.MapCatalogEndpoints();
app.MapSupplierEndpoints();
app.MapPurchaseOrderEndpoints();
app.MapBomEndpoints();
app.MapInventoryEndpoints();

app.Run();

public partial class Program;
