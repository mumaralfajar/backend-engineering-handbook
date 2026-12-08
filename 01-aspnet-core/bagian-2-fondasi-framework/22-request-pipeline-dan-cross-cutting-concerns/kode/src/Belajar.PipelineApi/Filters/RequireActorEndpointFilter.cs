// File: src/Belajar.PipelineApi/Filters/RequireActorEndpointFilter.cs
using Serilog.Context;

namespace Belajar.PipelineApi.Filters;

// Untuk Minimal API.
public sealed class RequireActorEndpointFilter(ActorContext actor) : IEndpointFilter
{
    public async ValueTask<object?> InvokeAsync(
        EndpointFilterInvocationContext context,
        EndpointFilterDelegate next)
    {
        if (!ActorHeader.TryRead(context.HttpContext.Request.Headers, out var userName))
        {
            // Short-circuit: next tidak dipanggil, handler tidak pernah berjalan.
            return TypedResults.Problem(
                title: ActorHeader.ErrorTitle,
                statusCode: StatusCodes.Status400BadRequest);
        }

        actor.Set(userName);

        using (LogContext.PushProperty("Actor", userName))
        {
            return await next(context);
        }
    }
}
