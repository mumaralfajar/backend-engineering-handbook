// File: solusi/latihan-4/Latihan4.Api/Controllers/ItemsController.cs
using Microsoft.AspNetCore.Mvc;

namespace Latihan4.Api.Controllers;

[ApiController]
[Route("api/v1/[controller]")]
public sealed class ItemsController : ControllerBase
{
    private static readonly ErpItem[] Katalog =
    [
        new("RM-JATI-PAPAN", "Papan Kayu Jati Grade A", 8_600_000m),
        new("FG-KURSI-MAKAN", "Kursi Makan Jati Solid", 950_000m)
    ];

    [HttpGet]
    public ActionResult<ErpItem[]> GetAll() => Ok(Katalog);

    [HttpGet("{code}")]
    public ActionResult<ErpItem> GetByCode(string code)
    {
        var item = Katalog.FirstOrDefault(x =>
            string.Equals(x.Code, code, StringComparison.OrdinalIgnoreCase));

        return item is null ? NotFound() : Ok(item);
    }
}

public sealed record ErpItem(string Code, string Name, decimal StandardPriceIdr);
