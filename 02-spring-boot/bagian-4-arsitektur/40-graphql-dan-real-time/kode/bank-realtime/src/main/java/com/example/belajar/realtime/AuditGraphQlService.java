package com.example.belajar.realtime;

import java.math.BigDecimal;
import java.nio.charset.StandardCharsets;
import java.util.Base64;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.concurrent.atomic.AtomicInteger;
import org.springframework.stereotype.Service;

@Service
public class AuditGraphQlService {
    public record CustomerInfo(String cifId, String fullName) {
    }

    public record JournalRow(String entryId, String direction, BigDecimal amount) {
    }

    public record AccountAuditView(String accountNumber, BigDecimal balance, CustomerInfo customer, List<JournalRow> entries, String nextCursor) {
    }

    private final Map<String, CustomerInfo> customerStore = Map.of(
            "CIF-001", new CustomerInfo("CIF-001", "Budi Santoso"),
            "CIF-002", new CustomerInfo("CIF-002", "Siti Rahmawati")
    );

    private final List<JournalRow> sampleEntries = List.of(
            new JournalRow("JRN-101", "CREDIT", new BigDecimal("500000")),
            new JournalRow("JRN-102", "DEBIT", new BigDecimal("150000")),
            new JournalRow("JRN-103", "CREDIT", new BigDecimal("300000")),
            new JournalRow("JRN-104", "DEBIT", new BigDecimal("100000"))
    );

    public List<AccountAuditView> queryAuditBatch(List<String> accountNumbers, int first, String afterCursor, AtomicInteger dbQueryCount) {
        // Query 1: ambil seluruh rekening dalam satu batch
        dbQueryCount.incrementAndGet();
        Map<String, String> accountToCif = new LinkedHashMap<>();
        for (String acc : accountNumbers) {
            accountToCif.put(acc, acc.startsWith("901") ? "CIF-001" : "CIF-002");
        }

        // Query 2: @BatchMapping mengambil seluruh customer sekaligus (mencegah N+1)
        dbQueryCount.incrementAndGet();
        Set<String> cifIds = Set.copyOf(accountToCif.values());
        Map<String, CustomerInfo> loadedCustomers = new LinkedHashMap<>();
        for (String cif : cifIds) {
            loadedCustomers.put(cif, customerStore.get(cif));
        }

        int offset = decodeCursor(afterCursor);
        int limit = Math.min(Math.max(first, 1), 50);
        int end = Math.min(offset + limit, sampleEntries.size());
        List<JournalRow> page = offset >= sampleEntries.size() ? List.of() : sampleEntries.subList(offset, end);
        String nextCursor = end < sampleEntries.size() ? encodeCursor(end) : null;

        return accountNumbers.stream()
                .map(acc -> new AccountAuditView(
                        acc,
                        new BigDecimal("10000000"),
                        loadedCustomers.get(accountToCif.get(acc)),
                        page,
                        nextCursor
                ))
                .toList();
    }

    public static String encodeCursor(int index) {
        return Base64.getEncoder().encodeToString(("idx:" + index).getBytes(StandardCharsets.UTF_8));
    }

    public static int decodeCursor(String cursor) {
        if (cursor == null || cursor.isBlank()) {
            return 0;
        }
        String decoded = new String(Base64.getDecoder().decode(cursor), StandardCharsets.UTF_8);
        return Integer.parseInt(decoded.replace("idx:", ""));
    }
}
