// File: src/Belajar.PipelineApi/Observability/CorrelationId.cs
using System.Buffers;

namespace Belajar.PipelineApi.Observability;

public static class CorrelationId
{
    public const string HeaderName = "X-Correlation-Id";
    public const int MinLength = 8;
    public const int MaxLength = 64;

    // Allowlist: hanya karakter yang aman ditulis ke log, header, dan kolom database.
    private static readonly SearchValues<char> AllowedCharacters = SearchValues.Create(
        "abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789-_.");

    public static bool IsValid(string? value) =>
        value is { Length: >= MinLength and <= MaxLength }
        && !value.AsSpan().ContainsAnyExcept(AllowedCharacters);

    public static string NewId() => Guid.NewGuid().ToString("N");
}

// Scoped: satu instance per request, dibaca oleh audit trail dan ProblemDetails.
public sealed class CorrelationContext
{
    public string CorrelationId { get; private set; } = "";

    public void Set(string correlationId) => CorrelationId = correlationId;
}
