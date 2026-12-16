using System.Security.Cryptography;
using System.Text;
using System.Text.Json;
using Microsoft.EntityFrameworkCore;

namespace MiniErp.Api;

public sealed record CreatePrRequest(string Id, decimal TotalIdr);
public sealed record CreatePoRequest(string Id, string PurchaseRequestId, int OrderedQty);
public sealed record GoodsReceiptRequest(string PoId, int Qty);
public sealed record IssueStockRequest(string Sku, int Qty);
public sealed record CreateInvoiceRequest(decimal DppIdr);
public sealed record InvoiceResult(decimal DppIdr, decimal PpnIdr, decimal TotalIdr);
public sealed record ServiceOutcome(bool Ok, int StatusCode, string Type, string Detail, object? Data = null);

public sealed class ErpM1Service(ErpDbContext db)
{
    private static readonly SemaphoreSlim StockIssueGate = new(1, 1);

    public async Task<ServiceOutcome> CreatePurchaseRequestAsync(string actor, CreatePrRequest req)
    {
        if (string.IsNullOrWhiteSpace(actor))
            return new ServiceOutcome(false, 400, "auth/missing-demo-user", "Header X-Demo-User wajib diisi.");
        var pr = new PurchaseRequest { Id = req.Id, CreatedBy = actor, TotalIdr = req.TotalIdr, Status = "Submitted" };
        db.PurchaseRequests.Add(pr);
        await db.SaveChangesAsync();
        return new ServiceOutcome(true, 201, "ok", "PR dibuat.", pr);
    }

    public async Task<ServiceOutcome> ApprovePurchaseRequestAsync(string prId, string approver, string role)
    {
        var pr = await db.PurchaseRequests.FirstOrDefaultAsync(x => x.Id == prId);
        if (pr is null)
            return new ServiceOutcome(false, 404, "pr/not-found", "PR tidak ditemukan.");
        if (string.Equals(pr.CreatedBy, approver, StringComparison.OrdinalIgnoreCase))
            return new ServiceOutcome(false, 403, "approval/self-approval-not-allowed", "Pembuat PR dilarang menyetujui PR sendiri (BR-07).");

        if (role == "Supervisor")
        {
            pr.SupervisorApprovedBy = approver;
            pr.Status = pr.TotalIdr > 25_000_000m ? "PendingManager" : "Approved";
        }
        else if (role == "Manajer")
        {
            if (pr.TotalIdr > 25_000_000m && pr.SupervisorApprovedBy is null)
                return new ServiceOutcome(false, 422, "approval/missing-supervisor-step", "Supervisor wajib menyetujui lebih dulu (BR-05).");
            pr.ManagerApprovedBy = approver;
            pr.Status = "Approved";
        }
        await db.SaveChangesAsync();
        return new ServiceOutcome(true, 200, "ok", "Approval diproses.", pr);
    }

    public async Task<ServiceOutcome> CreatePurchaseOrderAsync(CreatePoRequest req)
    {
        var pr = await db.PurchaseRequests.AsNoTracking().FirstOrDefaultAsync(x => x.Id == req.PurchaseRequestId);
        if (pr is null)
            return new ServiceOutcome(false, 404, "pr/not-found", "PR tidak ditemukan.");
        if (pr.Status != "Approved")
            return new ServiceOutcome(false, 422, "approval/pr-not-approved", "PO hanya boleh terbit setelah seluruh tahap approval PR selesai (BR-05).");

        var po = new PurchaseOrder { Id = req.Id, PurchaseRequestId = pr.Id, OrderedQty = req.OrderedQty, Status = "Open" };
        db.PurchaseOrders.Add(po);
        await db.SaveChangesAsync();
        return new ServiceOutcome(true, 201, "ok", "PO diterbitkan.", po);
    }

    public async Task<ServiceOutcome> RecordGoodsReceiptAsync(string idempotencyKey, GoodsReceiptRequest req)
    {
        if (string.IsNullOrWhiteSpace(idempotencyKey))
            return new ServiceOutcome(false, 400, "idempotency/missing-key", "Header Idempotency-Key wajib diisi.");

        var hash = Convert.ToHexString(SHA256.HashData(Encoding.UTF8.GetBytes($"{req.PoId}:{req.Qty}")));
        var existing = await db.Idempotencies.AsNoTracking().FirstOrDefaultAsync(x => x.Key == idempotencyKey);
        if (existing is not null)
        {
            if (existing.RequestHash != hash)
                return new ServiceOutcome(false, 409, "idempotency/payload-mismatch", "Idempotency-Key dipakai dengan payload berbeda.");
            var cachedPo = JsonSerializer.Deserialize<PurchaseOrder>(existing.ResponseJson);
            return new ServiceOutcome(true, 200, "ok", "GR replay idempoten (BR-29).", cachedPo);
        }

        var po = await db.PurchaseOrders.FirstOrDefaultAsync(x => x.Id == req.PoId);
        if (po is null)
            return new ServiceOutcome(false, 404, "po/not-found", "PO tidak ditemukan.");

        var maxAllowed = (int)Math.Floor(po.OrderedQty * 1.05m);
        if (po.ReceivedQty + req.Qty > maxAllowed)
            return new ServiceOutcome(false, 422, "gr/tolerance-exceeded", "Penerimaan melebihi toleransi 5% PO (BR-09).");

        po.ReceivedQty += req.Qty;
        if (po.ReceivedQty >= po.OrderedQty)
            po.Status = "Received";

        db.Idempotencies.Add(new ErpIdempotency
        {
            Key = idempotencyKey,
            RequestHash = hash,
            ResponseJson = JsonSerializer.Serialize(po),
        });
        await db.SaveChangesAsync();
        return new ServiceOutcome(true, 200, "ok", "GR dicatat.", po);
    }

    public async Task<ServiceOutcome> IssueStockAsync(IssueStockRequest req)
    {
        await StockIssueGate.WaitAsync();
        try
        {
            var stock = await db.WarehouseStocks.FirstOrDefaultAsync(x => x.Sku == req.Sku);
            if (stock is null)
                return new ServiceOutcome(false, 404, "inventory/sku-not-found", "SKU tidak ditemukan.");
            if (stock.OnHandQty < req.Qty)
                return new ServiceOutcome(false, 422, "inventory/insufficient-stock", "Stok on-hand tidak mencukupi (BR-11).");

            stock.OnHandQty -= req.Qty;
            stock.Version += 1;
            await db.SaveChangesAsync();
            return new ServiceOutcome(true, 200, "ok", "Stok dikeluarkan.", stock);
        }
        finally
        {
            StockIssueGate.Release();
        }
    }

    public static InvoiceResult CalculateInvoice(CreateInvoiceRequest req)
    {
        var ppn = Math.Round(req.DppIdr * 0.12m, 0, MidpointRounding.AwayFromZero);
        return new InvoiceResult(req.DppIdr, ppn, req.DppIdr + ppn);
    }
}
