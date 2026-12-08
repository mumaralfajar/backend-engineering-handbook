package com.example.belajar.pipeline.domain;

import jakarta.validation.Valid;
import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.Digits;
import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import java.math.BigDecimal;
import java.time.Instant;
import java.util.List;

public final class TransferDtos {

    private TransferDtos() {
    }

    public record TransferRequest(
            // Ikut menjadi bagian URI di header Location, jadi karakternya dibatasi.
            @NotNull @Pattern(regexp = "[A-Za-z0-9][A-Za-z0-9._-]{0,39}") String referenceId,
            @NotNull @Pattern(regexp = "\\d{10}") String sourceAccount,
            @NotNull @Pattern(regexp = "\\d{10}") String targetAccount,
            @NotNull @DecimalMin("10000.00") @Digits(integer = 14, fraction = 2) BigDecimal amountIdr) {
    }

    public record BatchRequest(@NotEmpty @Size(max = 20) List<@NotNull @Valid TransferRequest> items) {
    }

    public record TransferReceipt(String referenceId, BigDecimal amountIdr, Instant postedAt) {
    }
}
