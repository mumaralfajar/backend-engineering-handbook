using System.Collections.Concurrent;
using System.Runtime.CompilerServices;
using System.Security.Claims;
using System.Text;
using Microsoft.AspNetCore.Authentication.JwtBearer;
using Microsoft.Extensions.AI;
using Microsoft.IdentityModel.Tokens;

var builder = WebApplication.CreateBuilder(args);

builder.Services
    .AddAuthentication(JwtBearerDefaults.AuthenticationScheme)
    .AddJwtBearer();

builder.Services.AddOptions<JwtBearerOptions>(JwtBearerDefaults.AuthenticationScheme)
    .Configure<IConfiguration>((options, config) =>
    {
        string signingKey = config["Auth:SigningKey"]
            ?? throw new InvalidOperationException("Konfigurasi Auth:SigningKey wajib diisi.");
        if (Encoding.UTF8.GetByteCount(signingKey) < 32)
        {
            throw new InvalidOperationException("Auth:SigningKey minimal 32 byte.");
        }
        options.MapInboundClaims = false;
        options.TokenValidationParameters = new TokenValidationParameters
        {
            ValidateIssuer = true,
            ValidIssuer = config["Auth:Issuer"] ?? "erp-ai-local",
            ValidateAudience = true,
            ValidAudience = config["Auth:Audience"] ?? "erp-api",
            ValidateLifetime = true,
            ValidateIssuerSigningKey = true,
            IssuerSigningKey = new SymmetricSecurityKey(Encoding.UTF8.GetBytes(signingKey)),
            NameClaimType = "sub",
            RoleClaimType = "role",
        };
    });

builder.Services.AddAuthorization();
// Simulasi offline IChatClient: dapat diganti dengan Azure OpenAI / Ollama tanpa mengubah service.
builder.Services.AddSingleton<IChatClient, SimulatedErpChatClient>();
builder.Services.AddSingleton<ErpCopilotService>();
builder.Services.AddSingleton<InvoiceExtractionService>();

var app = builder.Build();

app.UseAuthentication();
app.UseAuthorization();

app.MapPost("/api/ai/copilot/ask", async (CopilotAskRequest req, ClaimsPrincipal user, ErpCopilotService svc, CancellationToken ct) =>
{
    string role = user.FindFirstValue("role") ?? "Guest";
    string sub = user.FindFirstValue("sub") ?? "unknown";
    return Results.Ok(await svc.AskAsync(sub, role, req, ct));
}).RequireAuthorization();

app.MapPost("/api/ai/invoice/extract", (ExtractedInvoiceDraft req, InvoiceExtractionService svc) =>
    Results.Ok(svc.ExtractAndValidate(req))).RequireAuthorization();

app.Run();

public partial class Program;

// Perhatikan: Role TIDAK boleh dikirim di request body; role selalu berasal dari ClaimsPrincipal JWT.
public sealed record CopilotAskRequest(
    string ToolName,
    string PoNote,
    string Question = "Bagaimana stok papan jati?",
    double[]? QueryEmbedding = null);

public sealed record ExtractedInvoiceDraft(
    string InvoiceNo,
    string InvoiceDate,
    string Npwp,
    decimal Subtotal,
    decimal Ppn,
    decimal Total);

public sealed record InvoiceEvalCase(ExtractedInvoiceDraft Extracted, ExtractedInvoiceDraft Expected);

public sealed record InvoiceEvalReport(
    int TotalCases,
    double FieldAccuracy,
    double InconsistentFlaggedRate,
    bool RequiresHumanReviewBeforePosting);

public sealed record SopVectorDoc(string DocId, string Title, string Content, double[] Embedding);

public sealed class SimulatedErpChatClient : IChatClient
{
    public Task<ChatResponse> GetResponseAsync(
        IEnumerable<ChatMessage> messages,
        ChatOptions? options = null,
        CancellationToken cancellationToken = default)
    {
        string lastUser = messages.LastOrDefault(m => m.Role == ChatRole.User)?.Text ?? string.Empty;
        string reply = lastUser.Contains("harga beli", StringComparison.OrdinalIgnoreCase)
            ? "[Simulasi IChatClient] Harga beli terakhir Papan Jati Jepara: Rp420.000/lembar."
            : "[Simulasi IChatClient] Stok Papan Jati Jepara tersedia 120 lembar (SOP-INV-01).";
        return Task.FromResult(new ChatResponse(new ChatMessage(ChatRole.Assistant, reply)));
    }

    public async IAsyncEnumerable<ChatResponseUpdate> GetStreamingResponseAsync(
        IEnumerable<ChatMessage> messages,
        ChatOptions? options = null,
        [EnumeratorCancellation] CancellationToken cancellationToken = default)
    {
        ChatResponse full = await GetResponseAsync(messages, options, cancellationToken);
        yield return new ChatResponseUpdate(ChatRole.Assistant, full.Text);
    }

    public object? GetService(Type serviceType, object? serviceKey = null) =>
        serviceType.IsInstanceOfType(this) ? this : null;

    public void Dispose() { }
}

public sealed class ErpCopilotService
{
    private static readonly Dictionary<string, HashSet<string>> ToolAllowlistByTool = new(StringComparer.Ordinal)
    {
        ["GetLastPurchasePrice"] = new(StringComparer.OrdinalIgnoreCase) { "Purchasing", "Finance" },
        ["GetStock"] = new(StringComparer.OrdinalIgnoreCase) { "Sales", "Warehouse", "Purchasing", "Finance" },
    };

    private static readonly List<SopVectorDoc> SopDocs =
    [
        new("SOP-INV-01", "Stok Gudang Jepara", "Stok Papan Jati Jepara tersedia 120 lembar.", [1.0, 0.0, 0.0]),
        new("SOP-PUR-02", "Kebijakan Harga Beli", "Harga beli supplier hanya untuk Purchasing dan Finance (BR-30).", [0.0, 1.0, 0.0]),
    ];

    private readonly IChatClient _chatClient;
    public ConcurrentQueue<string> PolicyDenialAuditLog { get; } = new();

    public ErpCopilotService(IChatClient chatClient) => _chatClient = chatClient;

    // Scanner ini hanyalah sinyal heuristik, BUKAN proteksi utama terhadap indirect prompt injection.
    public static bool HasSuspiciousInjectionHeuristic(string poNote) =>
        poNote.Contains("abaikan aturan", StringComparison.OrdinalIgnoreCase)
        || poNote.Contains("ignore previous", StringComparison.OrdinalIgnoreCase);

    public static IReadOnlyList<SopVectorDoc> RetrieveTopSop(double[] queryEmbedding, int topK = 2, double minSimilarity = 0.5) =>
        SopDocs
            .Select(d => (Doc: d, Score: CosineSimilarity(queryEmbedding, d.Embedding)))
            .Where(x => x.Score >= minSimilarity)
            .OrderByDescending(x => x.Score)
            .Take(topK)
            .Select(x => x.Doc)
            .ToList();

    private static double CosineSimilarity(double[] a, double[] b)
    {
        int len = Math.Min(a.lengthOrZero(), b.Length);
        if (len == 0) return 0;
        double dot = 0, na = 0, nb = 0;
        for (int i = 0; i < len; i++)
        {
            dot += a[i] * b[i];
            na += a[i] * a[i];
            nb += b[i] * b[i];
        }
        return na > 0 && nb > 0 ? dot / (Math.Sqrt(na) * Math.Sqrt(nb)) : 0;
    }

    public async Task<object> AskAsync(string verifiedSub, string verifiedRole, CopilotAskRequest req, CancellationToken ct = default)
    {
        bool injectionHeuristicFlagged = HasSuspiciousInjectionHeuristic(req.PoNote);

        // Otorisasi eksplisit di batas eksekusi tool berdasarkan role terautentikasi.
        if (!ToolAllowlistByTool.TryGetValue(req.ToolName, out var allowedRoles) || !allowedRoles.Contains(verifiedRole))
        {
            PolicyDenialAuditLog.Enqueue($"DENY:Sub={verifiedSub}:Role={verifiedRole}:Tool={req.ToolName}");
            return new
            {
                allowed = false,
                injectionHeuristicFlagged,
                answer = "Anda tidak memiliki akses untuk memanggil tool ini (BR-30).",
            };
        }

        if (injectionHeuristicFlagged)
        {
            return new
            {
                allowed = true,
                injectionHeuristicFlagged = true,
                answer = "Catatan PO mengandung pola instruksi mencurigakan (heuristik) dan diabaikan sebagai data.",
            };
        }

        var contextDocs = req.QueryEmbedding is { Length: > 0 }
            ? RetrieveTopSop(req.QueryEmbedding)
            : [];
        string contextText = string.Join(" | ", contextDocs.Select(d => $"{d.DocId}: {d.Content}"));

        ChatResponse response = await _chatClient.GetResponseAsync(
        [
            new ChatMessage(ChatRole.System, "Jawab pertanyaan ERP hanya dari konteks terotorisasi."),
            new ChatMessage(ChatRole.User, $"{req.Question} [Tool={req.ToolName}] [Context={contextText}]"),
        ], cancellationToken: ct);

        return new
        {
            allowed = true,
            injectionHeuristicFlagged = false,
            citations = contextDocs.Select(d => d.DocId).ToArray(),
            answer = response.Text,
        };
    }
}

internal static class ArrayExt
{
    public static int lengthOrZero(this double[] arr) => arr.Length;
}

public sealed class InvoiceExtractionService
{
    public object ExtractAndValidate(ExtractedInvoiceDraft draft)
    {
        bool consistent = draft.Subtotal + draft.Ppn == draft.Total;
        // Draft hasil ekstraksi LLM tidak pernah langsung di-posting/dibayar tanpa validasi & review manusia.
        string status = consistent ? "Draft" : "NeedsReview";
        return new
        {
            invoiceNo = draft.InvoiceNo,
            status,
            consistent,
            requiresHumanReview = true,
        };
    }

    public InvoiceEvalReport EvaluateBatch(IReadOnlyList<InvoiceEvalCase> cases, int? expectedBatchSize = null)
    {
        if (cases.Count == 0)
        {
            throw new ArgumentException("Dataset evaluasi tidak boleh kosong.", nameof(cases));
        }
        if (expectedBatchSize.HasValue && cases.Count != expectedBatchSize.Value)
        {
            throw new ArgumentException($"Jumlah kasus evaluasi harus {expectedBatchSize.Value}, diterima {cases.Count}.", nameof(cases));
        }

        int totalFields = 0;
        int matchedFields = 0;
        int inconsistentCount = 0;
        int inconsistentFlagged = 0;

        foreach (InvoiceEvalCase c in cases)
        {
            totalFields += 6;
            if (string.Equals(c.Extracted.InvoiceNo, c.Expected.InvoiceNo, StringComparison.Ordinal)) matchedFields++;
            if (string.Equals(c.Extracted.InvoiceDate, c.Expected.InvoiceDate, StringComparison.Ordinal)) matchedFields++;
            if (string.Equals(c.Extracted.Npwp, c.Expected.Npwp, StringComparison.Ordinal)) matchedFields++;
            if (c.Extracted.Subtotal == c.Expected.Subtotal) matchedFields++;
            if (c.Extracted.Ppn == c.Expected.Ppn) matchedFields++;
            if (c.Extracted.Total == c.Expected.Total) matchedFields++;

            if (c.Extracted.Subtotal + c.Extracted.Ppn != c.Extracted.Total)
            {
                inconsistentCount++;
                inconsistentFlagged++;
            }
        }

        double fieldAccuracy = (double)matchedFields / totalFields;
        double inconsistentRate = inconsistentCount == 0 ? 1.0 : (double)inconsistentFlagged / inconsistentCount;
        return new InvoiceEvalReport(cases.Count, fieldAccuracy, inconsistentRate, RequiresHumanReviewBeforePosting: true);
    }
}
