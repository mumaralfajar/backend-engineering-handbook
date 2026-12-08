// File: src/Belajar.PipelineApi/Filters/RequireActorActionFilter.cs
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.Mvc.Filters;
using Microsoft.AspNetCore.Mvc.Infrastructure;
using Serilog.Context;

namespace Belajar.PipelineApi.Filters;

// Untuk controller MVC. Aturannya sama, tipe context-nya berbeda.
public sealed class RequireActorActionFilter(
    ActorContext actor,
    ProblemDetailsFactory problemDetailsFactory) : IAsyncActionFilter
{
    public async Task OnActionExecutionAsync(
        ActionExecutingContext context,
        ActionExecutionDelegate next)
    {
        if (!ActorHeader.TryRead(context.HttpContext.Request.Headers, out var userName))
        {
            // Mengisi Result tanpa memanggil next menghentikan eksekusi action.
            var problem = problemDetailsFactory.CreateProblemDetails(
                context.HttpContext,
                statusCode: StatusCodes.Status400BadRequest,
                title: ActorHeader.ErrorTitle);
            context.Result = new ObjectResult(problem) { StatusCode = problem.Status };
            return;
        }

        actor.Set(userName);

        using (LogContext.PushProperty("Actor", userName))
        {
            await next();
        }
    }
}
