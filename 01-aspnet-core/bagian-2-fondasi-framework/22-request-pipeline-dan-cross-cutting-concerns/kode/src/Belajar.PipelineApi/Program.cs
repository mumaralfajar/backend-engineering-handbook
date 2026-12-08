// File: src/Belajar.PipelineApi/Program.cs
using Belajar.PipelineApi.Domain;
using Belajar.PipelineApi.Endpoints;
using Belajar.PipelineApi.ErrorHandling;
using Belajar.PipelineApi.Filters;
using Belajar.PipelineApi.Observability;
using Belajar.PipelineApi.Security;

var builder = WebApplication.CreateBuilder(args);

builder.AddErpLogging();
builder.AddErpCors();

builder.Services.AddSingleton(TimeProvider.System);
builder.Services.AddSingleton<PurchaseRequestStore>();
builder.Services.AddSingleton<IAuditTrail, InMemoryAuditTrail>();
builder.Services.AddScoped<CorrelationContext>();
builder.Services.AddScoped<ActorContext>();
builder.Services.AddScoped<PurchaseRequestService>();
builder.Services.AddScoped<WorkOrderService>();
builder.Services.AddScoped<RequireActorActionFilter>();
builder.Services.AddControllers();

builder.Services.AddProblemDetails(options =>
{
    options.CustomizeProblemDetails = context =>
    {
        var correlation = context.HttpContext.RequestServices.GetRequiredService<CorrelationContext>();
        context.ProblemDetails.Extensions["correlationId"] = correlation.CorrelationId;
    };
});
builder.Services.AddExceptionHandler<FallbackExceptionHandler>();

var app = builder.Build();

// Urutan ini disengaja. Request melewati dari atas ke bawah, response sebaliknya.
app.UseMiddleware<CorrelationIdMiddleware>(); // 1. semua log berikutnya punya CorrelationId
app.UseErpRequestLogging();                   // 2. mengukur dan mencatat status akhir
app.UseExceptionHandler();                    // 3. mengubah exception menjadi ProblemDetails
app.UseStatusCodePages();                     // 4. memberi body pada 404/405 yang kosong
app.UseCors(CorsSetup.PolicyName);            // 5. menjawab preflight dan menambah header CORS

app.MapGet("/health", () => TypedResults.Ok(new { status = "ok" }));
app.MapPurchaseRequestApi();
app.MapControllers();

app.Run();

public partial class Program;
