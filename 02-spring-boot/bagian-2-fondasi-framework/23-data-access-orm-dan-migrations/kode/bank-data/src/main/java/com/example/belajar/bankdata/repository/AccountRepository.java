// File: kode/bank-data/src/main/java/com/example/belajar/bankdata/repository/AccountRepository.java
package com.example.belajar.bankdata.repository;

import com.example.belajar.bankdata.domain.Account;
import com.example.belajar.bankdata.domain.AccountProductType;
import com.example.belajar.bankdata.domain.AccountStatus;
import java.math.BigDecimal;
import java.time.Instant;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface AccountRepository extends JpaRepository<Account, UUID> {

    Optional<Account> findByAccountNumber(String accountNumber);

    List<Account> findByCustomerIdAndStatusOrderByOpenedAtDesc(UUID customerId, AccountStatus status);

    boolean existsByAccountNumber(String accountNumber);

    @Query("""
            SELECT new com.example.belajar.bankdata.repository.AccountSummaryView(
                a.id, a.accountNumber, a.productType, a.balance, a.dailyTransferLimit, a.status
            )
            FROM Account a
            WHERE a.branchId = :branchId AND a.status = :status
            ORDER BY a.accountNumber ASC
            """)
    List<AccountSummaryView> findSummariesByBranchAndStatus(
            @Param("branchId") Long branchId,
            @Param("status") AccountStatus status);

    @Query("""
            SELECT COALESCE(SUM(a.balance), 0)
            FROM Account a
            WHERE a.customerId = :customerId AND a.status = com.example.belajar.bankdata.domain.AccountStatus.ACTIVE
            """)
    BigDecimal sumActiveBalanceByCustomerId(@Param("customerId") UUID customerId);

    @Modifying(clearAutomatically = true, flushAutomatically = true)
    @Query("""
            UPDATE Account a
            SET a.dailyTransferLimit = :newLimit, a.updatedAt = :updatedAt
            WHERE a.productType = :productType AND a.status = com.example.belajar.bankdata.domain.AccountStatus.ACTIVE
            """)
    int updateDailyLimitByProductType(
            @Param("productType") AccountProductType productType,
            @Param("newLimit") BigDecimal newLimit,
            @Param("updatedAt") Instant updatedAt);

    @Query(
            value = """
                    SELECT account_number
                    FROM accounts
                    WHERE status = 'ACTIVE' AND balance >= :minBalance
                    ORDER BY balance DESC, account_number ASC
                    """,
            nativeQuery = true)
    List<String> findHighBalanceAccountNumbersNative(@Param("minBalance") BigDecimal minBalance);
}
