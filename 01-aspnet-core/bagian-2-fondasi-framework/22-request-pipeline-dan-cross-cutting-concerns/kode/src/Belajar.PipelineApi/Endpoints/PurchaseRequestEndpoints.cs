// File: src/Belajar.PipelineApi/Endpoints/PurchaseRequestEndpoints.cs
using Belajar.PipelineApi.Domain;
using Belajar.PipelineApi.Filters;

namespace Belajar.PipelineApi.Endpoints;

public static class PurchaseRequestEndpoints
{
    public static void MapPurchaseRequestApi(this IEndpointRouteBuilder app)
    {
        var group = app.MapGroup("/api/v1/purchase-requests");

        group.MapPost("/", (CreatePurchaseRequest request, PurchaseRequestService service) =>
        {
            if (string.IsNullOrWhiteSpace(request.SupplierCode) || request.TotalAmountIdr <= 0)
            {
                return Results.ValidationProblem(new Dictionary<string, string[]>
                {
                    ["request"] = ["supplierCode wajib diisi dan totalAmountIdr harus positif."]
                });
            }

            var created = service.Create(request);
            return Results.Created($"/api/v1/purchase-requests/{created.Number}", created);
        })
        .AddEndpointFilter<RequireActorEndpointFilter>();

        group.MapGet("/{number}", (string number, PurchaseRequestStore store) =>
            store.Find(number) is { } found ? Results.Ok(found) : Results.NotFound());

        group.MapGet("/{number}/audit", (string number, IAuditTrail auditTrail) =>
            TypedResults.Ok(auditTrail.FindByEntity(number)));
    }
}
