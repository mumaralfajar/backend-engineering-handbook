package com.example.belajar.testing;

import java.util.Map;
import java.util.Set;

public final class BiFastContractVerifier {
    private static final Set<String> REQUIRED_FIELDS = Set.of(
            "endToEndId", "sourceAccount", "targetAccount", "amount", "status"
    );

    private BiFastContractVerifier() {}

    public static void verifyTransferResponse(Map<String, Object> payload) {
        for (String field : REQUIRED_FIELDS) {
            if (!payload.containsKey(field) || payload.get(field) == null) {
                throw new IllegalStateException("Kontrak BI-FAST melanggar field wajib: " + field);
            }
        }
        if (!(payload.get("amount") instanceof Number n) || n.longValue() <= 0) {
            throw new IllegalStateException("Kontrak BI-FAST mewajibkan amount positif");
        }
    }
}
