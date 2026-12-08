// File: src/Belajar.ValidationApi/Validation/FluentValidationFilter.cs
using FluentValidation;

namespace Belajar.ValidationApi.Validation;

public sealed class FluentValidationFilter<TRequest>(IValidator<TRequest> validator) : IEndpointFilter
    where TRequest : class
{
    public async ValueTask<object?> InvokeAsync(
        EndpointFilterInvocationContext context,
        EndpointFilterDelegate next)
    {
        var argument = context.Arguments.OfType<TRequest>().FirstOrDefault();
        if (argument is null)
        {
            return TypedResults.BadRequest("Payload request tidak ditemukan.");
        }

        var result = await validator.ValidateAsync(argument, context.HttpContext.RequestAborted);
        if (!result.IsValid)
        {
            return TypedResults.ValidationProblem(
                result.ToDictionary(),
                title: "Validasi input work order gagal.");
        }

        return await next(context);
    }
}
