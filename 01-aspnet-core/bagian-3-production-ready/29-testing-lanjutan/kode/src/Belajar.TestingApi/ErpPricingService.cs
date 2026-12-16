namespace Belajar.TestingApi;

public sealed record TaxLineResult(decimal LineNet, decimal DppNilaiLain, decimal Ppn, decimal Total);
public sealed record StockValuation(decimal OnHandQty, decimal TotalValue, decimal MovingAverageCost);

public sealed class ErpPricingService
{
    private readonly TimeProvider _time;

    public ErpPricingService(TimeProvider time) => _time = time;

    public TaxLineResult CalculatePpnBr24(decimal qty, decimal unitPrice, decimal discountRate)
    {
        if (qty <= 0 || unitPrice < 0 || discountRate < 0 || discountRate >= 1)
            throw new ArgumentException("Parameter baris faktur tidak valid");

        decimal lineNet = Math.Round(qty * unitPrice * (1m - discountRate), 0, MidpointRounding.AwayFromZero);
        decimal dpp = Math.Round(lineNet * 11m / 12m, 0, MidpointRounding.AwayFromZero);
        decimal ppn = Math.Round(dpp * 0.12m, 0, MidpointRounding.AwayFromZero);
        return new TaxLineResult(lineNet, dpp, ppn, lineNet + ppn);
    }

    public StockValuation ReceiveAndIssueBr13(decimal initQty, decimal initValue, decimal inQty, decimal inCost, decimal outQty)
    {
        decimal qty = initQty + inQty;
        decimal totalVal = initValue + (inQty * inCost);
        decimal avg = Math.Round(totalVal / qty, 6, MidpointRounding.AwayFromZero);

        decimal outVal = outQty == qty ? totalVal : Math.Round(outQty * avg, 4, MidpointRounding.AwayFromZero);
        decimal remQty = qty - outQty;
        decimal remVal = totalVal - outVal;
        return new StockValuation(remQty, remVal, avg);
    }

    public bool IsReservationExpired(DateTimeOffset reservedAtUtc) =>
        _time.GetUtcNow() > reservedAtUtc.AddDays(14);
}

public static class CourierContractVerifier
{
    private static readonly string[] RequiredKeys = ["trackingNo", "deliveryOrderNo", "status", "deliveredAtUtc"];

    public static bool IsValidPayload(IReadOnlyDictionary<string, object?> payload) =>
        RequiredKeys.All(k => payload.TryGetValue(k, out object? v) && v is not null);
}
