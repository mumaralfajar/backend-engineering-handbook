using System.Collections.Concurrent;

namespace Belajar.ArchApi;

public sealed record IssueMaterialCommand(string WarehouseCode, string Sku, decimal Quantity);

public sealed record IssueMaterialResult(string WarehouseCode, string Sku, decimal RemainingStock);

public sealed class InsufficientStockException(string message) : Exception(message);

public interface IStockLedgerPort
{
    decimal GetAvailableStock(string warehouseCode, string sku);
    decimal DeductStock(string warehouseCode, string sku, decimal quantity);
}

public sealed class InMemoryStockLedgerAdapter : IStockLedgerPort
{
    private readonly ConcurrentDictionary<string, decimal> _stocks = new();

    public InMemoryStockLedgerAdapter()
    {
        _stocks["WH01:RM-STL-01"] = 100m;
        _stocks["WH01:RM-ALU-02"] = 20m;
    }

    public decimal GetAvailableStock(string warehouseCode, string sku)
        => _stocks.GetValueOrDefault($"{warehouseCode}:{sku}", 0m);

    public decimal DeductStock(string warehouseCode, string sku, decimal quantity)
    {
        string key = $"{warehouseCode}:{sku}";
        decimal current = _stocks.GetValueOrDefault(key, 0m);
        decimal remaining = current - quantity;
        _stocks[key] = remaining;
        return remaining;
    }
}

public sealed class IssueMaterialUseCase(IStockLedgerPort ledgerPort)
{
    public IssueMaterialResult Execute(IssueMaterialCommand command)
    {
        if (command.Quantity <= 0m)
        {
            throw new ArgumentException("Jumlah material harus lebih dari nol.");
        }

        decimal available = ledgerPort.GetAvailableStock(command.WarehouseCode, command.Sku);
        if (available < command.Quantity)
        {
            throw new InsufficientStockException(
                $"Stok {command.Sku} di {command.WarehouseCode} tidak mencukupi (tersedia {available}, diminta {command.Quantity}).");
        }

        decimal remaining = ledgerPort.DeductStock(command.WarehouseCode, command.Sku, command.Quantity);
        return new IssueMaterialResult(command.WarehouseCode, command.Sku, remaining);
    }
}

public sealed class BarcodeScannerAclAdapter(IssueMaterialUseCase useCase)
{
    public IssueMaterialResult HandleRawScan(string rawBarcodeFrame)
    {
        string[] parts = rawBarcodeFrame.Split('|', StringSplitOptions.TrimEntries);
        if (parts.Length != 3 || !decimal.TryParse(parts[2], out decimal qty))
        {
            throw new ArgumentException("Format frame barcode scanner tidak valid. Gunakan WH|SKU|QTY.");
        }

        var command = new IssueMaterialCommand(parts[0], parts[1], qty);
        return useCase.Execute(command);
    }
}
