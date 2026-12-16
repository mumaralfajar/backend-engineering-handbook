bool IsEnvelopeValid(string? eventId, string? companyCode, DateTimeOffset? occurredAt) =>
    !string.IsNullOrWhiteSpace(eventId) && !string.IsNullOrWhiteSpace(companyCode) && occurredAt.HasValue;

if (!IsEnvelopeValid("ev-1", "JRF", DateTimeOffset.UtcNow)) throw new Exception("Envelope lengkap harus valid");
if (IsEnvelopeValid("", "JRF", DateTimeOffset.UtcNow)) throw new Exception("EventId kosong wajib ditolak");

Console.WriteLine("LULUS EventEnvelopeValidator");
