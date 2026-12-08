package com.example.belajar.latihan2;

import java.math.BigDecimal;
import java.time.Instant;

public final class LoanMapping {

    private LoanMapping() {
    }

    public record LoanEntity(
            String contractNo,
            BigDecimal principalIdr,
            BigDecimal costOfFundRate,
            String internalCreditNote,
            String customerMemo,
            Instant disbursedAtUtc
    ) {
    }

    public record LoanPublicDto(
            String contractNo,
            BigDecimal principalIdr,
            String customerMemo,
            Instant disbursedAtUtc
    ) {
    }

    public static LoanPublicDto toPublicDto(LoanEntity entity) {
        return new LoanPublicDto(
                entity.contractNo(),
                entity.principalIdr(),
                entity.customerMemo(),
                entity.disbursedAtUtc()
        );
    }
}
