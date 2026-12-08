// File: bank-rest/src/main/java/com/example/belajar/rest/dto/LedgerDtos.java
package com.example.belajar.rest.dto;

import com.example.belajar.rest.domain.LedgerStore.EntryType;
import com.example.belajar.rest.domain.LedgerStore.LedgerEntity;
import java.math.BigDecimal;
import java.time.Instant;
import java.util.List;

public final class LedgerDtos {

    private LedgerDtos() {
    }

    public record CreateLedgerRequest(
            String accountNumber,
            EntryType type,
            BigDecimal amountIdr,
            String remarks
    ) {
    }

    public record LedgerEntryV1(
            long id,
            String accountNumber,
            EntryType type,
            BigDecimal amountIdr,
            String remarks,
            Instant createdAtUtc
    ) {
    }

    public record MonetaryAmountV2(BigDecimal valueIdr, String currency) {
    }

    public record LedgerEntryV2(
            long id,
            String accountNumber,
            EntryType type,
            MonetaryAmountV2 amount,
            String remarks,
            Instant recordedAtUtc
    ) {
    }

    public record OffsetPageDto<T>(
            List<T> items,
            long totalElements,
            int page,
            int size,
            boolean hasNext
    ) {
    }

    public record CursorPageDto<T>(
            List<T> items,
            String nextCursor,
            boolean hasMore
    ) {
    }

    public record ApiErrorDto(String error) {
    }

    public static LedgerEntryV1 toV1(LedgerEntity entity) {
        return new LedgerEntryV1(
                entity.id(),
                entity.accountNumber(),
                entity.type(),
                entity.amountIdr(),
                entity.remarks(),
                entity.createdAtUtc()
        );
    }

    public static LedgerEntryV2 toV2(LedgerEntity entity) {
        return new LedgerEntryV2(
                entity.id(),
                entity.accountNumber(),
                entity.type(),
                new MonetaryAmountV2(entity.amountIdr(), "IDR"),
                entity.remarks(),
                entity.createdAtUtc()
        );
    }
}
