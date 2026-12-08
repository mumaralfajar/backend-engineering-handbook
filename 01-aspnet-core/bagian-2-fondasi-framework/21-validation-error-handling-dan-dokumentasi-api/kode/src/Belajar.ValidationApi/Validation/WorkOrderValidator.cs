// File: src/Belajar.ValidationApi/Validation/WorkOrderValidator.cs
using Belajar.ValidationApi.Domain;
using FluentValidation;

namespace Belajar.ValidationApi.Validation;

public sealed class WorkOrderValidator : AbstractValidator<CreateWorkOrderRequest>
{
    public WorkOrderValidator()
    {
        RuleFor(x => x.OrderNumber)
            .NotEmpty().WithMessage("Nomor work order wajib diisi.")
            .Matches(@"^WO-\d{4}-\d{3}$").WithMessage("Nomor work order wajib berformat 'WO-YYYY-NNN'.");

        RuleFor(x => x.MaterialSku)
            .NotEmpty().WithMessage("SKU material wajib diisi.")
            .Matches(@"^JRF-[A-Z0-9]{4}$").WithMessage("Format SKU material tidak valid.");

        RuleFor(x => x.Quantity)
            .InclusiveBetween(1, 5000).WithMessage("Kuantitas produksi harus antara 1 dan 5.000 unit.");

        RuleFor(x => x.BudgetLimitIdr)
            .GreaterThan(0m).WithMessage("Batas anggaran harus lebih besar dari nol.");

        RuleFor(x => x.DueDateUtc)
            .GreaterThan(x => x.StartDateUtc)
            .WithMessage("Tanggal jatuh tempo wajib lebih akhir daripada tanggal mulai produksi.");
    }
}
