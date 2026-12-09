// File: kode/bank-data/src/main/java/com/example/belajar/bankdata/repository/AccountEntryRepository.java
package com.example.belajar.bankdata.repository;

import com.example.belajar.bankdata.domain.AccountEntry;
import java.time.Instant;
import java.util.UUID;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface AccountEntryRepository extends JpaRepository<AccountEntry, UUID> {

    // Record projection: lima kolom, tanpa entity di persistence context.
    // id ikut di ORDER BY agar urutan antarhalaman tetap pasti saat posted_at sama.
    @Query(value = """
            SELECT new com.example.belajar.bankdata.repository.EntryView(
                e.postedAt, e.direction, e.amount, e.description, e.referenceNumber)
            FROM AccountEntry e
            WHERE e.account.id = :accountId AND e.postedAt >= :from AND e.postedAt < :to
            ORDER BY e.postedAt DESC, e.id DESC
            """,
            countQuery = """
            SELECT COUNT(e) FROM AccountEntry e
            WHERE e.account.id = :accountId AND e.postedAt >= :from AND e.postedAt < :to
            """)
    Page<EntryView> findHistory(
            @Param("accountId") UUID accountId,
            @Param("from") Instant from,
            @Param("to") Instant to,
            Pageable pageable);
}
