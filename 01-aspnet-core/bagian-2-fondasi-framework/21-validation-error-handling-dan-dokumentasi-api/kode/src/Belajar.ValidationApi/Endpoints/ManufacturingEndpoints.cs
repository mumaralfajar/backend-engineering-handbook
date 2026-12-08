// File: src/Belajar.ValidationApi/Endpoints/ManufacturingEndpoints.cs
using Belajar.ValidationApi.Domain;
using Belajar.ValidationApi.Validation;
using Microsoft.AspNetCore.Http.HttpResults;

namespace Belajar.ValidationApi.Endpoints;

public static class ManufacturingEndpoints
{
    public static RouteGroupBuilder MapManufacturingApi(this IEndpointRouteBuilder routes)
    {
        var group = routes.MapGroup("/api/v1")
            .WithTags("Manufaktur PT Jati Rekaan Furnitama");

        group.MapPost("/materials", CreateMaterial)
            .WithName("CreateMaterial")
            .WithSummary("Mendaftarkan material baku baru (validasi DataAnnotations .NET 10)")
            .Produces<MaterialResponse>(StatusCodes.Status201Created)
            .ProducesValidationProblem()
            .ProducesProblem(StatusCodes.Status409Conflict);

        group.MapPost("/work-orders", CreateWorkOrder)
            .DisableValidation()
            .AddEndpointFilter<FluentValidationFilter<CreateWorkOrderRequest>>()
            .WithName("CreateWorkOrder")
            .WithSummary("Membuat work order produksi (validasi FluentValidation lintas field)")
            .Produces<WorkOrderResponse>(StatusCodes.Status201Created)
            .ProducesValidationProblem()
            .ProducesProblem(StatusCodes.Status404NotFound)
            .ProducesProblem(StatusCodes.Status409Conflict)
            .ProducesProblem(StatusCodes.Status422UnprocessableEntity);

        group.MapGet("/work-orders/{orderNumber}", GetWorkOrder)
            .WithName("GetWorkOrder")
            .WithSummary("Mengambil detail work order berdasarkan nomor")
            .Produces<WorkOrderResponse>(StatusCodes.Status200OK)
            .ProducesProblem(StatusCodes.Status404NotFound);

        group.MapPost("/diagnostics/simulate-crash", SimulateCrash)
            .WithName("SimulateCrash")
            .WithSummary("Simulasi error internal untuk verifikasi ProblemDetails 500 tersanitasi")
            .ProducesProblem(StatusCodes.Status500InternalServerError);

        return group;
    }

    private static Created<MaterialResponse> CreateMaterial(
        CreateMaterialRequest request,
        ManufacturingStore store)
    {
        var created = store.AddMaterial(request);
        return TypedResults.Created($"/api/v1/materials/{created.Sku}", created);
    }

    private static Created<WorkOrderResponse> CreateWorkOrder(
        CreateWorkOrderRequest request,
        ManufacturingStore store)
    {
        var created = store.CreateWorkOrder(request);
        return TypedResults.Created($"/api/v1/work-orders/{created.OrderNumber}", created);
    }

    private static Ok<WorkOrderResponse> GetWorkOrder(
        string orderNumber,
        ManufacturingStore store)
    {
        return TypedResults.Ok(store.GetWorkOrder(orderNumber));
    }

    private static IResult SimulateCrash()
    {
        throw new InvalidOperationException("Koneksi internal ERP-DB-CLUSTER-01 terputus (rahasia).");
    }
}
