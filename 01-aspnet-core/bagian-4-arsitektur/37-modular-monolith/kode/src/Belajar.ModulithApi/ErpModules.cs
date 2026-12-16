using System.Collections.Concurrent;
using System.Reflection;

namespace ErpModules.Inventory.Contracts
{
    public interface IInventoryModuleApi
    {
        bool TryReserveStock(string sku, decimal qty);
        decimal GetAvailable(string sku);
    }
}

namespace ErpModules.Inventory.Internal
{
    using ErpModules.Inventory.Contracts;

    internal sealed class InventoryStockStore : IInventoryModuleApi
    {
        private readonly ConcurrentDictionary<string, decimal> _stocks = new();

        public InventoryStockStore()
        {
            _stocks["FG-BOLT-10"] = 200m;
        }

        public bool TryReserveStock(string sku, decimal qty)
        {
            decimal current = _stocks.GetValueOrDefault(sku, 0m);
            if (qty <= 0m || current < qty)
            {
                return false;
            }
            _stocks[sku] = current - qty;
            return true;
        }

        public decimal GetAvailable(string sku) => _stocks.GetValueOrDefault(sku, 0m);
    }
}

namespace ErpModules.Shared
{
    public sealed record SalesOrderConfirmedEvent(string SoNumber, string Sku, decimal Qty);

    public sealed class InProcessEventBus
    {
        private readonly List<Action<SalesOrderConfirmedEvent>> _handlers = [];

        public void Subscribe(Action<SalesOrderConfirmedEvent> handler) => _handlers.Add(handler);

        public void Publish(SalesOrderConfirmedEvent ev)
        {
            foreach (var handler in _handlers)
            {
                handler(ev);
            }
        }
    }
}

namespace ErpModules.Production
{
    using ErpModules.Shared;

    public sealed class ProductionModuleListener
    {
        public List<string> PlannedWorkOrders { get; } = [];

        public ProductionModuleListener(InProcessEventBus bus)
        {
            bus.Subscribe(ev => PlannedWorkOrders.Add($"WO-FOR-{ev.SoNumber}:{ev.Sku}"));
        }
    }
}

namespace ErpModules.Sales
{
    using ErpModules.Inventory.Contracts;
    using ErpModules.Shared;

    public sealed class SalesOrderModuleService(IInventoryModuleApi inventoryApi, InProcessEventBus bus)
    {
        public bool ConfirmOrder(string soNumber, string sku, decimal qty)
        {
            if (!inventoryApi.TryReserveStock(sku, qty))
            {
                return false;
            }
            bus.Publish(new SalesOrderConfirmedEvent(soNumber, sku, qty));
            return true;
        }
    }
}

namespace Belajar.ModulithApi
{
    public static class ModuleBoundaryGuard
    {
        public static IReadOnlyList<string> VerifyAssembly(Assembly assembly)
        {
            var violations = new List<string>();
            foreach (Type type in assembly.GetTypes())
            {
                string? ownerModule = ExtractModule(type.Namespace);
                if (ownerModule is null) continue;

                foreach (ConstructorInfo ctor in type.GetConstructors(BindingFlags.Public | BindingFlags.NonPublic | BindingFlags.Instance))
                {
                    foreach (ParameterInfo param in ctor.GetParameters())
                    {
                        CheckTarget(type, ownerModule, param.ParameterType, violations);
                    }
                }
            }
            return violations;
        }

        private static void CheckTarget(Type owner, string ownerModule, Type target, List<string> violations)
        {
            string? targetNs = target.Namespace;
            string? targetModule = ExtractModule(targetNs);
            if (targetModule is null || ownerModule == targetModule) return;

            if (targetNs is not null && targetNs.Contains(".Internal", StringComparison.Ordinal))
            {
                violations.Add($"{owner.FullName} melanggar batas dengan mengakses {target.FullName}");
            }
        }

        private static string? ExtractModule(string? ns)
        {
            const string prefix = "ErpModules.";
            if (ns is null || !ns.StartsWith(prefix, StringComparison.Ordinal)) return null;
            string rest = ns[prefix.Length..];
            int dot = rest.IndexOf('.');
            return dot == -1 ? rest : rest[..dot];
        }
    }
}
