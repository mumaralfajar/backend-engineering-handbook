// File: kode/bank-data/src/main/java/com/example/belajar/bankdata/web/PageResponse.java
package com.example.belajar.bankdata.web;

import java.util.List;
import org.springframework.data.domain.Page;

// Bentuk JSON milik API sendiri; struktur PageImpl bukan kontrak yang stabil.
public record PageResponse<T>(List<T> items, int page, int size, long totalItems, int totalPages) {

    public static <T> PageResponse<T> from(Page<T> page) {
        return new PageResponse<>(
                page.getContent(), page.getNumber(), page.getSize(), page.getTotalElements(), page.getTotalPages());
    }
}
