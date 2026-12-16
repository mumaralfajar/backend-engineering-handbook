using System.Collections.Concurrent;

namespace Belajar.CqrsApi;

public interface ICommandHandler<in TCommand, out TResult>
{
    TResult Handle(TCommand command);
}

public interface IQueryHandler<in TQuery, out TResult>
{
    TResult Handle(TQuery query);
}

public sealed record ReceiveGoodsCommand(string Sku, decimal Quantity, string PoNumber);
public sealed record ReceiveGoodsResult(string EventId, string Sku, decimal UpdatedStock);
public sealed record GoodsReceivedEvent(string EventId, string Sku, decimal Quantity, decimal BalanceAfter, string PoNumber);

public sealed record GetPpicDashboardQuery(string Sku);
public sealed record PpicDashboardView(string Sku, decimal CurrentStock, decimal TotalReceivedToday, int ReceiptCount, string LastPoNumber);

public sealed class ErpCqrsStore
{
    public ConcurrentDictionary<string, decimal> WriteStocks { get; } = new();
    public ConcurrentDictionary<string, PpicDashboardView> ReadDashboard { get; } = new();

    public ErpCqrsStore()
    {
        WriteStocks["RM-STL-01"] = 100m;
        ReadDashboard["RM-STL-01"] = new PpicDashboardView("RM-STL-01", 100m, 0m, 0, "-");
    }
}

public sealed class PpicDashboardProjector(ErpCqrsStore store)
{
    public void Project(GoodsReceivedEvent ev)
    {
        store.ReadDashboard.AddOrUpdate(
            ev.Sku,
            _ => new PpicDashboardView(ev.Sku, ev.BalanceAfter, ev.Quantity, 1, ev.PoNumber),
            (_, existing) => existing with
            {
                CurrentStock = ev.BalanceAfter,
                TotalReceivedToday = existing.TotalReceivedToday + ev.Quantity,
                ReceiptCount = existing.ReceiptCount + 1,
                LastPoNumber = ev.PoNumber
            });
    }
}

public sealed class ReceiveGoodsCommandHandler(ErpCqrsStore store, PpicDashboardProjector projector)
    : ICommandHandler<ReceiveGoodsCommand, ReceiveGoodsResult>
{
    public ReceiveGoodsResult Handle(ReceiveGoodsCommand command)
    {
        if (command.Quantity <= 0m)
        {
            throw new ArgumentException("Jumlah penerimaan harus positif.");
        }

        decimal updated = store.WriteStocks.AddOrUpdate(
            command.Sku,
            command.Quantity,
            (_, current) => current + command.Quantity);

        string eventId = Guid.NewGuid().ToString("N");
        projector.Project(new GoodsReceivedEvent(eventId, command.Sku, command.Quantity, updated, command.PoNumber));
        return new ReceiveGoodsResult(eventId, command.Sku, updated);
    }
}

public sealed class GetPpicDashboardQueryHandler(ErpCqrsStore store)
    : IQueryHandler<GetPpicDashboardQuery, PpicDashboardView?>
{
    public PpicDashboardView? Handle(GetPpicDashboardQuery query)
        => store.ReadDashboard.GetValueOrDefault(query.Sku);
}
