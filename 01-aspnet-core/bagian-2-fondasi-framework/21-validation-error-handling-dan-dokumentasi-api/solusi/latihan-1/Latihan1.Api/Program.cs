using System.ComponentModel.DataAnnotations;

var builder = WebApplication.CreateBuilder(args);
builder.Services.AddValidation();
builder.Services.AddProblemDetails();

var app = builder.Build();

app.MapPost("/qc-lots", (CreateQcLotRequest request) =>
{
    return TypedResults.Created($"/qc-lots/{request.LotCode}", request);
});

app.Run();

public sealed record CreateQcLotRequest : IValidatableObject
{
    [Required]
    [RegularExpression(@"^QC-\d{4}$", ErrorMessage = "Kode lot wajib berformat 'QC-NNNN'.")]
    public string LotCode { get; init; } = string.Empty;

    [Range(1, 5000)]
    public int LotSize { get; init; }

    [Range(1, 500)]
    public int SampleCount { get; init; }

    public IEnumerable<ValidationResult> Validate(ValidationContext validationContext)
    {
        if (SampleCount > LotSize)
        {
            yield return new ValidationResult(
                "Jumlah sampel uji tidak boleh melebihi ukuran lot produksi.",
                [nameof(SampleCount), nameof(LotSize)]);
        }
    }
}

public partial class Program;
