// File: solusi/latihan-2/src/main/java/com/example/belajar/latihan2/CustomerAccountRepository.java
package com.example.belajar.latihan2;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface CustomerAccountRepository extends JpaRepository<CustomerAccount, UUID> {

    Optional<CustomerAccount> findByAccountNumber(String accountNumber);

    List<CustomerAccount> findByCustomerCifAndStatusOrderByAccountNumberAsc(String customerCif, String status);

    @Query("""
            SELECT new com.example.belajar.latihan2.CustomerAccountSummary(
                a.id, a.accountNumber, a.balance, a.status
            )
            FROM CustomerAccount a
            WHERE a.segment = :segment
            ORDER BY a.accountNumber ASC
            """)
    List<CustomerAccountSummary> findSummariesBySegment(@Param("segment") String segment);

    @Query("SELECT COALESCE(SUM(a.balance), 0) FROM CustomerAccount a WHERE a.customerCif = :cif AND a.status = 'ACTIVE'")
    BigDecimal sumActiveBalanceByCif(@Param("cif") String cif);

    @Modifying(clearAutomatically = true, flushAutomatically = true)
    @Query("""
            UPDATE CustomerAccount a
            SET a.status = :newStatus, a.updatedAt = :updatedAt
            WHERE a.customerCif = :cif AND a.status = 'ACTIVE'
            """)
    int freezeActiveByCif(
            @Param("cif") String cif,
            @Param("newStatus") String newStatus,
            @Param("updatedAt") Instant updatedAt);
}
