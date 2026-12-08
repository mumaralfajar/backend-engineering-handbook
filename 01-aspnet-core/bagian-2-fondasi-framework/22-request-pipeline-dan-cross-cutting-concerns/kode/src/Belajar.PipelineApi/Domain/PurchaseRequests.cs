// File: src/Belajar.PipelineApi/Domain/PurchaseRequests.cs
using System.Collections.Concurrent;
using System.Globalization;
using Belajar.PipelineApi.Filters;
using Belajar.PipelineApi.Observability;

namespace Belajar.PipelineApi.Domain;

public sealed record CreatePurchaseRequest(string SupplierCode, decimal TotalAmountIdr, string? Note);

public sealed record PurchaseRequest(
    string Number,
    string SupplierCode,
    decimal TotalAmountIdr,
    DateTimeOffset CreatedAtUtc);

public sealed class PurchaseRequestStore
{
    private readonly ConcurrentDictionary<string, PurchaseRequest> _items = new();
    private int _sequence;

    public string NextNumber() => $"PR-{Interlocked.Increment(ref _sequence):D5}";

    public void Add(PurchaseRequest purchaseRequest) =>
        _items[purchaseRequest.Number] = purchaseRequest;

    public PurchaseRequest? Find(string number) => _items.GetValueOrDefault(number);
}

public sealed partial class PurchaseRequestService(
    PurchaseRequestStore store,
    IAuditTrail auditTrail,
    CorrelationContext correlation,
    ActorContext actor,
    TimeProvider clock,
    ILogger<PurchaseRequestService> logger)
{
    public PurchaseRequest Create(CreatePurchaseRequest request)
    {
        var purchaseRequest = new PurchaseRequest(
            store.NextNumber(),
            request.SupplierCode,
            request.TotalAmountIdr,
            clock.GetUtcNow());

        auditTrail.Append(new AuditEntry(
            nameof(PurchaseRequest),
            purchaseRequest.Number,
            "Create",
            actor.UserName,
            purchaseRequest.CreatedAtUtc,
            Before: null,
            After: string.Create(
                CultureInfo.InvariantCulture,
                $"supplier={purchaseRequest.SupplierCode}; total={purchaseRequest.TotalAmountIdr}"),
            correlation.CorrelationId));
        store.Add(purchaseRequest);

        LogCreated(logger, purchaseRequest.Number, purchaseRequest.TotalAmountIdr);
        return purchaseRequest;
    }

    // Template tetap, nilai menjadi property terpisah. Field Note sengaja tidak dicatat.
    [LoggerMessage(
        Level = LogLevel.Information,
        Message = "Purchase request {PurchaseRequestNumber} dibuat senilai {TotalAmountIdr}.")]
    private static partial void LogCreated(
        ILogger logger, string purchaseRequestNumber, decimal totalAmountIdr);
}
