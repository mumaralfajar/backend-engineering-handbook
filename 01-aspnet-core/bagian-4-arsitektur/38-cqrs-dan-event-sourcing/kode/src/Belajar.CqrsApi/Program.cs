using Belajar.CqrsApi;

var builder = WebApplication.CreateBuilder(args);
builder.Services.AddSingleton<ErpCqrsStore>();
builder.Services.AddSingleton<PpicDashboardProjector>();
builder.Services.AddSingleton<ICommandHandler<ReceiveGoodsCommand, ReceiveGoodsResult>, ReceiveGoodsCommandHandler>();
builder.Services.AddSingleton<IQueryHandler<GetPpicDashboardQuery, PpicDashboardView?>, GetPpicDashboardQueryHandler>();

var app = builder.Build();

app.MapPost("/api/v1/cqrs/goods-receipt", (
    ReceiveGoodsCommand cmd,
    ICommandHandler<ReceiveGoodsCommand, ReceiveGoodsResult> handler) =>
{
    try
    {
        return Results.Ok(handler.Handle(cmd));
    }
    catch (ArgumentException ex)
    {
        return Results.Problem(title: "Command Invalid", detail: ex.Message, statusCode: StatusCodes.Status400BadRequest);
    }
});

app.MapGet("/api/v1/cqrs/dashboard/ppic/{sku}", (
    string sku,
    IQueryHandler<GetPpicDashboardQuery, PpicDashboardView?> handler) =>
{
    var view = handler.Handle(new GetPpicDashboardQuery(sku));
    return view is not null ? Results.Ok(view) : Results.NotFound();
});

app.Run();

public partial class Program;
