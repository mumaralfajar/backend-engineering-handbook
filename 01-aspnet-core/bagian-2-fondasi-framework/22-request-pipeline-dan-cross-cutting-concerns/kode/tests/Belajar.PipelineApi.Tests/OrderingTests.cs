// File: tests/Belajar.PipelineApi.Tests/OrderingTests.cs
using System.Collections.Concurrent;
using Microsoft.AspNetCore.Builder;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.Mvc.Filters;
using Microsoft.AspNetCore.TestHost;
using Microsoft.Extensions.DependencyInjection;
using Xunit;

namespace Belajar.PipelineApi.Tests;

public sealed class Trace
{
    public ConcurrentQueue<string> Steps { get; } = new();

    public void Add(string step) => Steps.Enqueue(step);
}

[AttributeUsage(AttributeTargets.Class | AttributeTargets.Method)]
public sealed class TraceFilterAttribute(string name) : ActionFilterAttribute
{
    public override void OnActionExecuting(ActionExecutingContext context) =>
        context.HttpContext.RequestServices.GetRequiredService<Trace>().Add($"{name}:sebelum");

    public override void OnActionExecuted(ActionExecutedContext context) =>
        context.HttpContext.RequestServices.GetRequiredService<Trace>().Add($"{name}:sesudah");
}

[ApiController]
[Route("trace")]
[TraceFilter("controller")]
public sealed class TraceController(Trace trace) : ControllerBase
{
    [HttpGet]
    [TraceFilter("action")]
    public IActionResult Get()
    {
        trace.Add("handler");
        return NoContent();
    }
}

public sealed class OrderingTests
{
    private static void Use(WebApplication app, Trace trace, string name) =>
        app.Use(async (context, next) =>
        {
            trace.Add($"{name}:masuk");
            await next(context);
            trace.Add($"{name}:keluar");
        });

    private static Func<EndpointFilterInvocationContext, EndpointFilterDelegate, ValueTask<object?>>
        Filter(Trace trace, string name) => async (context, next) =>
        {
            trace.Add($"{name}:sebelum");
            var result = await next(context);
            trace.Add($"{name}:sesudah");
            return result;
        };

    [Fact]
    public async Task MiddlewareLaluEndpointFilter_BersarangSepertiBawang()
    {
        var trace = new Trace();
        await using var app = await MiniApp.StartAsync(_ => { }, app =>
        {
            Use(app, trace, "A");
            Use(app, trace, "B");
            var group = app.MapGroup("").AddEndpointFilter(Filter(trace, "group"));
            group.MapGet("/trace", () => trace.Add("handler"))
                .AddEndpointFilter(Filter(trace, "endpoint1"))
                .AddEndpointFilter(Filter(trace, "endpoint2"));
        });

        await app.GetTestClient().GetAsync("/trace");

        Assert.Equal(
            [
                "A:masuk", "B:masuk",
                "group:sebelum", "endpoint1:sebelum", "endpoint2:sebelum",
                "handler",
                "endpoint2:sesudah", "endpoint1:sesudah", "group:sesudah",
                "B:keluar", "A:keluar"
            ],
            trace.Steps);
    }

    [Fact]
    public async Task ActionFilter_UrutanGlobalControllerAction()
    {
        var trace = new Trace();
        await using var app = await MiniApp.StartAsync(
            builder =>
            {
                builder.Services.AddSingleton(trace);
                builder.Services.AddControllers(options =>
                    options.Filters.Add(new TraceFilterAttribute("global")));
            },
            app => app.MapControllers());

        await app.GetTestClient().GetAsync("/trace");

        Assert.Equal(
            [
                "global:sebelum", "controller:sebelum", "action:sebelum",
                "handler",
                "action:sesudah", "controller:sesudah", "global:sesudah"
            ],
            trace.Steps);
    }

    [Fact]
    public async Task WebApplication_SudahMenjalankanRoutingSebelumMiddlewarePertama()
    {
        string? seen = null;
        await using var app = await MiniApp.StartAsync(_ => { }, app =>
        {
            app.Use(async (context, next) =>
            {
                seen = context.GetEndpoint()?.DisplayName;
                await next(context);
            });
            app.MapGet("/ping", () => "pong");
        });

        await app.GetTestClient().GetAsync("/ping");

        Assert.Equal("HTTP: GET /ping", seen);
    }
}
