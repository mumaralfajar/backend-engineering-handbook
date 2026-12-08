// File: src/Belajar.PipelineApi/Domain/WorkOrders.cs
using System.ComponentModel.DataAnnotations;
using Belajar.PipelineApi.Filters;
using Belajar.PipelineApi.Observability;

namespace Belajar.PipelineApi.Domain;

public sealed record ReleaseWorkOrderRequest([Range(1, 10_000)] int PlannedQuantity);

public sealed record ReleasedWorkOrder(
    string Number,
    int PlannedQuantity,
    string ReleasedBy,
    DateTimeOffset ReleasedAtUtc);

public sealed partial class WorkOrderService(
    IAuditTrail auditTrail,
    CorrelationContext correlation,
    ActorContext actor,
    TimeProvider clock,
    ILogger<WorkOrderService> logger)
{
    public ReleasedWorkOrder Release(string number, int plannedQuantity)
    {
        var released = new ReleasedWorkOrder(number, plannedQuantity, actor.UserName, clock.GetUtcNow());

        auditTrail.Append(new AuditEntry(
            "WorkOrder",
            number,
            "Release",
            actor.UserName,
            released.ReleasedAtUtc,
            Before: "status=Draft",
            After: "status=Released",
            correlation.CorrelationId));

        LogReleased(logger, number, plannedQuantity);
        return released;
    }

    [LoggerMessage(
        Level = LogLevel.Information,
        Message = "Work order {WorkOrderNumber} dirilis sejumlah {PlannedQuantity}.")]
    private static partial void LogReleased(ILogger logger, string workOrderNumber, int plannedQuantity);
}
