using System.ComponentModel.DataAnnotations;
using Scalar.AspNetCore;

var builder = WebApplication.CreateBuilder(args);

builder.Services.AddValidation();
builder.Services.AddOpenApi(options =>
{
    options.AddDocumentTransformer((doc, _, _) =>
    {
        doc.Info.Title = "Furnitama Inspection OpenAPI";
        doc.Info.Version = "v1";
        return Task.CompletedTask;
    });
});

var app = builder.Build();

if (app.Environment.IsDevelopment())
{
    app.MapOpenApi();
    app.MapScalarApiReference();
}

app.MapPost("/api/notes", (CreateNoteRequest note) => TypedResults.Created("/api/notes/1", note))
    .WithName("CreateInspectionNote")
    .WithSummary("Mencatat catatan inspeksi mutu kayu")
    .Produces<CreateNoteRequest>(StatusCodes.Status201Created)
    .ProducesValidationProblem();

app.Run();

public sealed record CreateNoteRequest(
    [property: Required, StringLength(120, MinimumLength = 5)] string Summary);

public partial class Program;
