// File: bank-rest/src/main/java/com/example/belajar/rest/domain/LedgerStore.java
package com.example.belajar.rest.domain;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.nio.charset.StandardCharsets;
import java.time.Clock;
import java.time.Instant;
import java.util.Base64;
import java.util.Comparator;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.atomic.AtomicLong;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageImpl;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Sort;
import org.springframework.stereotype.Repository;

@Repository
public class LedgerStore {

    public enum EntryType {
        CREDIT,
        DEBIT
    }

    public record LedgerEntity(
            long id,
            String accountNumber,
            EntryType type,
            BigDecimal amountIdr,
            int internalRiskScore,
            String remarks,
            Instant createdAtUtc
    ) {
    }

    public record CursorSlice(
            List<LedgerEntity> items,
            String nextCursor,
            boolean hasMore
    ) {
    }

    private static final Set<String> ALLOWED_SORTS = Set.of("id", "amountIdr", "createdAtUtc");

    private final Map<Long, LedgerEntity> store = new ConcurrentHashMap<>();
    private final AtomicLong seq = new AtomicLong(0);
    private final Clock clock;

    public LedgerStore(Clock clock) {
        this.clock = clock;
        Instant base = Instant.parse("2026-12-01T08:00:00Z");
        seed("9010000017", EntryType.CREDIT, new BigDecimal("1500000.00"), 12, "Setoran awal kliring", base.plusSeconds(60));
        seed("9010000017", EntryType.DEBIT, new BigDecimal("250000.00"), 18, null, base.plusSeconds(120));
        seed("9010000028", EntryType.CREDIT, new BigDecimal("4750000.00"), 8, "Pembayaran invoice vendor", base.plusSeconds(180));
        seed("9010000039", EntryType.DEBIT, new BigDecimal("820000.00"), 41, "Transfer BI-FAST", base.plusSeconds(240));
        seed("9010000017", EntryType.CREDIT, new BigDecimal("3100000.00"), 5, null, base.plusSeconds(300));
        seed("9010000041", EntryType.DEBIT, new BigDecimal("95000.00"), 22, "Biaya administrasi", base.plusSeconds(360));
    }

    private void seed(
            String account,
            EntryType type,
            BigDecimal amount,
            int risk,
            String remarks,
            Instant atUtc
    ) {
        long id = seq.incrementAndGet();
        store.put(id, new LedgerEntity(id, account, type, amount.setScale(2, RoundingMode.HALF_UP), risk, remarks, atUtc));
    }

    public LedgerEntity findById(long id) {
        return store.get(id);
    }

    public LedgerEntity create(String accountNumber, EntryType type, BigDecimal amountIdr, String remarks) {
        long id = seq.incrementAndGet();
        String cleanRemarks = (remarks == null || remarks.isBlank()) ? null : remarks.trim();
        LedgerEntity created = new LedgerEntity(
                id,
                accountNumber.trim(),
                type,
                amountIdr.setScale(2, RoundingMode.HALF_UP),
                10,
                cleanRemarks,
                Instant.now(clock)
        );
        store.put(id, created);
        return created;
    }

    public Page<LedgerEntity> queryOffset(
            Pageable pageable,
            EntryType type,
            BigDecimal minAmountIdr
    ) {
        Comparator<LedgerEntity> comparator = buildComparator(pageable.getSort());

        List<LedgerEntity> filtered = store.values().stream()
                .filter(e -> type == null || e.type() == type)
                .filter(e -> minAmountIdr == null || e.amountIdr().compareTo(minAmountIdr) >= 0)
                .sorted(comparator)
                .toList();

        int start = Math.min((int) pageable.getOffset(), filtered.size());
        int end = Math.min(start + pageable.getPageSize(), filtered.size());
        return new PageImpl<>(filtered.subList(start, end), pageable, filtered.size());
    }

    public CursorSlice queryCursor(String cursor, int limit, EntryType type) {
        long afterId = 0L;
        if (cursor != null && !cursor.isBlank()) {
            try {
                String decoded = new String(Base64.getUrlDecoder().decode(cursor), StandardCharsets.UTF_8);
                if (!decoded.startsWith("id:")) {
                    throw new IllegalArgumentException("Format cursor tidak valid.");
                }
                afterId = Long.parseLong(decoded.substring(3));
            } catch (IllegalArgumentException ex) {
                throw new IllegalArgumentException("Format cursor tidak valid.", ex);
            }
        }

        int boundedLimit = Math.clamp(limit, 1, 50);
        long threshold = afterId;

        List<LedgerEntity> fetched = store.values().stream()
                .filter(e -> e.id() > threshold)
                .filter(e -> type == null || e.type() == type)
                .sorted(Comparator.comparingLong(LedgerEntity::id))
                .limit(boundedLimit + 1L)
                .toList();

        boolean hasMore = fetched.size() > boundedLimit;
        List<LedgerEntity> items = hasMore ? fetched.subList(0, boundedLimit) : fetched;
        String nextCursor = (hasMore && !items.isEmpty())
                ? Base64.getUrlEncoder().withoutPadding()
                        .encodeToString(("id:" + items.getLast().id()).getBytes(StandardCharsets.UTF_8))
                : null;

        return new CursorSlice(items, nextCursor, hasMore);
    }

    private Comparator<LedgerEntity> buildComparator(Sort sort) {
        if (sort.isUnsorted()) {
            return Comparator.comparingLong(LedgerEntity::id);
        }

        Comparator<LedgerEntity> combined = null;
        for (Sort.Order order : sort) {
            String prop = order.getProperty();
            if (!ALLOWED_SORTS.contains(prop)) {
                throw new IllegalArgumentException("Kolom sort tidak diizinkan: " + prop);
            }
            Comparator<LedgerEntity> current = switch (prop) {
                case "amountIdr" -> Comparator.comparing(LedgerEntity::amountIdr);
                case "createdAtUtc" -> Comparator.comparing(LedgerEntity::createdAtUtc);
                default -> Comparator.comparingLong(LedgerEntity::id);
            };
            if (order.isDescending()) {
                current = current.reversed();
            }
            combined = (combined == null) ? current : combined.thenComparing(current);
        }
        return combined.thenComparingLong(LedgerEntity::id);
    }
}
