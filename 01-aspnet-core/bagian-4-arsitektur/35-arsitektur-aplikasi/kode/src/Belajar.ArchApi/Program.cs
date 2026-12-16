using Belajar.ArchApi;

var builder = WebApplication.CreateBuilder(args);
builder.Services.AddSingleton<IStockLedgerPort, InMemoryStockLedgerAdapter>();
builder.Services.AddSingleton<IssueMaterialUseCase>();
builder.Services.AddSingleton<BarcodeScannerAclAdapter>();

var app = builder.Build();

app.MapPost("/api/v1/arch/scanner/issue", (ScannerIssueRequest request, BarcodeScannerAclAdapter acl) =>
{
    try
    {
        var result = acl.HandleRawScan(request.RawFrame);
        return Results.Ok(result);
    }
    catch (ArgumentException ex)
    {
        return Results.Problem(title: "Frame Scanner Invalid", detail: ex.Message, statusCode: StatusCodes.Status400BadRequest);
    }
    catch (InsufficientStockException ex)
    {
        return Results.Problem(title: "Stok Tidak Mencukupi", detail: ex.Message, statusCode: StatusCodes.Status422UnprocessableEntity);
    }
});

app.Run();

public sealed record ScannerIssueRequest(string RawFrame);

public partial class Program;
