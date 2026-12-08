// File: src/Belajar.PipelineApi/Domain/AuditTrail.cs
using System.Collections.Concurrent;

namespace Belajar.PipelineApi.Domain;

// Bentuk minimal NFR-08: pengguna, waktu UTC, nilai sebelum/sesudah, correlation ID.
public sealed record AuditEntry(
    string EntityType,
    string EntityId,
    string Action,
    string UserName,
    DateTimeOffset OccurredAtUtc,
    string? Before,
    string After,
    string CorrelationId);

public interface IAuditTrail
{
    void Append(AuditEntry entry);

    IReadOnlyList<AuditEntry> FindByEntity(string entityId);
}

// Hanya menambah, tidak ada method ubah atau hapus. Isinya hilang saat proses mati.
public sealed class InMemoryAuditTrail : IAuditTrail
{
    private readonly ConcurrentQueue<AuditEntry> _entries = new();

    public void Append(AuditEntry entry) => _entries.Enqueue(entry);

    public IReadOnlyList<AuditEntry> FindByEntity(string entityId) =>
        [.. _entries.Where(entry => entry.EntityId == entityId)];
}
