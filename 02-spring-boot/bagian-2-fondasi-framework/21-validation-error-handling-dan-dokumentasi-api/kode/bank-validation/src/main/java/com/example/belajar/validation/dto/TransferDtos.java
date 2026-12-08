// File: bank-validation/src/main/java/com/example/belajar/validation/dto/TransferDtos.java
package com.example.belajar.validation.dto;

import com.example.belajar.validation.validation.BankAccountNumber;
import com.example.belajar.validation.validation.DifferentAccounts;
import io.swagger.v3.oas.annotations.media.Schema;
import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.Digits;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import java.math.BigDecimal;
import java.time.Instant;

public final class TransferDtos {

    private TransferDtos() {}

    @DifferentAccounts
    @Schema(description = "Payload permintaan transfer antar rekening Bank Kenari")
    public record TransferRequest(
            @Schema(example = "TRX-2026-001", description = "ID referensi unik untuk idempotency")
            @NotBlank(message = "ReferenceId wajib diisi.")
            @Pattern(regexp = "^TRX-\\d{4}-\\d{3}$", message = "Format referenceId wajib 'TRX-YYYY-NNN'.")
            String referenceId,

            @Schema(example = "KN-01000001")
            @NotBlank(message = "Rekening asal wajib diisi.")
            @BankAccountNumber
            String sourceAccount,

            @Schema(example = "KN-02000002")
            @NotBlank(message = "Rekening tujuan wajib diisi.")
            @BankAccountNumber
            String targetAccount,

            @Schema(example = "150000.00", description = "Nominal transfer dalam rupiah BigDecimal")
            @NotNull(message = "Nominal transfer wajib diisi.")
            @DecimalMin(value = "1000.00", message = "Nominal transfer minimal Rp 1.000,00.")
            @Digits(integer = 14, fraction = 2, message = "Format nominal maksimal 14 digit bulat dan 2 digit desimal.")
            BigDecimal amountIdr,

            @Schema(example = "Pembayaran bahan bangunan cabang")
            @Size(max = 120, message = "Catatan maksimal 120 karakter.")
            String note) {}

    public record TransferResponse(
            String referenceId,
            String sourceAccount,
            String targetAccount,
            BigDecimal amountIdr,
            BigDecimal remainingBalanceIdr,
            Instant processedAtUtc) {}

    public record AccountSummaryResponse(
            String accountNumber,
            BigDecimal balanceIdr,
            String currency) {}
}
