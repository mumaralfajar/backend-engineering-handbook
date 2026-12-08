// File: src/Belajar.PipelineApi/Controllers/WorkOrdersController.cs
using Belajar.PipelineApi.Domain;
using Belajar.PipelineApi.Filters;
using Microsoft.AspNetCore.Mvc;

namespace Belajar.PipelineApi.Controllers;

[ApiController]
[Route("api/v1/work-orders")]
public sealed class WorkOrdersController(WorkOrderService service) : ControllerBase
{
    [HttpPost("{number}/release")]
    [ServiceFilter<RequireActorActionFilter>]
    public ActionResult<ReleasedWorkOrder> Release(string number, ReleaseWorkOrderRequest request) =>
        service.Release(number, request.PlannedQuantity);
}
