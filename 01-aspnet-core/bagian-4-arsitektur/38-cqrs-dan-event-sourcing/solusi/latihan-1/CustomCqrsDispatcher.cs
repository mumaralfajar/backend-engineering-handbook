using System.Diagnostics;

var write = new Dictionary<string, decimal> { ["RM-STL-01"] = 100m };
var read = new Dictionary<string, decimal>(write);

ICommandHandler<ReceiveCmd, decimal> cmdHandler = new ReceiveHandler(write, read);
IQueryHandler<StockQuery, decimal> qryHandler = new StockQueryHandler(read);

decimal updated = cmdHandler.Handle(new ReceiveCmd("RM-STL-01", 50m));
Debug.Assert(updated == 150m);
Debug.Assert(qryHandler.Handle(new StockQuery("RM-STL-01")) == 150m);
Console.WriteLine("LULUS: CustomCqrsDispatcher");

interface ICommandHandler<in TCmd, out TRes> { TRes Handle(TCmd cmd); }
interface IQueryHandler<in TQry, out TRes> { TRes Handle(TQry qry); }

sealed record ReceiveCmd(string Sku, decimal Qty);
sealed record StockQuery(string Sku);

sealed class ReceiveHandler(Dictionary<string, decimal> write, Dictionary<string, decimal> read)
    : ICommandHandler<ReceiveCmd, decimal>
{
    public decimal Handle(ReceiveCmd cmd)
    {
        decimal next = write.GetValueOrDefault(cmd.Sku) + cmd.Qty;
        write[cmd.Sku] = next;
        read[cmd.Sku] = next;
        return next;
    }
}

sealed class StockQueryHandler(Dictionary<string, decimal> read) : IQueryHandler<StockQuery, decimal>
{
    public decimal Handle(StockQuery qry) => read.GetValueOrDefault(qry.Sku);
}
