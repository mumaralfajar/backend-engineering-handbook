using FluentValidation;

var builder = WebApplication.CreateBuilder(args);
builder.Services.AddProblemDetails();
builder.Services.AddValidatorsFromAssemblyContaining<Program>();

var app = builder.Build();

app.MapPost("/shipments", (CreateShipmentRequest request) =>
{
    return TypedResults.Created($"/shipments/{request.WaybillCode}", request);
}).AddEndpointFilter<ValidationFilter<CreateShipmentRequest>>();

app.Run();

public sealed record CreateShipmentRequest(
    string WaybillCode,
    string Priority,
    string? UrgentReason,
    decimal FreightCostIdr,
    DateTimeOffset DispatchedAtUtc,
    DateTimeOffset EstimatedArrivalUtc);

public sealed class ShipmentValidator : AbstractValidator<CreateShipmentRequest>
{
    public ShipmentValidator()
    {
        RuleFor(x => x.WaybillCode)
            .NotEmpty()
            .Matches(@"^JRF-SHP-\d{3}$");

        RuleFor(x => x.FreightCostIdr).GreaterThan(0m);

        RuleFor(x => x.EstimatedArrivalUtc)
            .GreaterThan(x => x.DispatchedAtUtc)
            .WithMessage("Estimasi tiba wajib lebih akhir dari waktu pengiriman.");

        When(x => string.Equals(x.Priority, "URGENT", StringComparison.OrdinalIgnoreCase), () =>
        {
            RuleFor(x => x.UrgentReason)
                .NotEmpty()
                .MinimumLength(10)
                .WithMessage("Pengiriman URGENT wajib menyertakan alasan minimal 10 karakter.");
        });
    }
}

public sealed class ValidationFilter<TRequest>(IValidator<TRequest> validator) : IEndpointFilter
    where TRequest : class
{
    public async ValueTask<object?> InvokeAsync(
        EndpointFilterInvocationContext context,
        EndpointFilterDelegate next)
    {
        var req = context.Arguments.OfType<TRequest>().FirstOrDefault();
        if (req is null)
        {
            return TypedResults.BadRequest();
        }

        var result = await validator.ValidateAsync(req, context.HttpContext.RequestAborted);
        if (!result.IsValid)
        {
            return TypedResults.ValidationProblem(result.ToDictionary());
        }

        return await next(context);
    }
}

public partial class Program;
