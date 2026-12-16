using System.Diagnostics;

var bus = new EventBus();
List<string> workOrders = [];
bus.Subscribe<SalesOrderConfirmed>(ev => workOrders.Add($"WO-{ev.SoNumber}"));
bus.Publish(new SalesOrderConfirmed("SO-01", "FG-BOLT-10"));

Debug.Assert(workOrders.Count == 1 && workOrders[0] == "WO-SO-01");
Console.WriteLine("LULUS: InProcessDomainEventBus");

sealed record SalesOrderConfirmed(string SoNumber, string Sku);

sealed class EventBus
{
    private readonly Dictionary<Type, List<Action<object>>> _handlers = new();

    public void Subscribe<T>(Action<T> handler)
    {
        if (!_handlers.TryGetValue(typeof(T), out var list))
        {
            list = [];
            _handlers[typeof(T)] = list;
        }
        list.Add(obj => handler((T)obj));
    }

    public void Publish<T>(T ev) where T : notnull
    {
        if (_handlers.TryGetValue(typeof(T), out var list))
        {
            foreach (var h in list) h(ev);
        }
    }
}
