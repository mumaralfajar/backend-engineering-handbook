// File: kode/bank-data/src/main/java/com/example/belajar/bankdata/repository/AccountRepository.java
package com.example.belajar.bankdata.repository;

import com.example.belajar.bankdata.domain.Account;
import com.example.belajar.bankdata.domain.AccountStatus;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface AccountRepository extends JpaRepository<Account, UUID> {

    Optional<Account> findByAccountNumber(String accountNumber);

    @EntityGraph(attributePaths = "branch")
    Optional<Account> findWithBranchByAccountNumber(String accountNumber);

    // Versi naif: hanya memuat accounts. Menyentuh customer sesudahnya memicu N+1.
    List<Account> findByBranchIdOrderByAccountNumber(Long branchId);

    // Solusi 1: fetch join.
    @Query("""
            SELECT a FROM Account a
            JOIN FETCH a.customer
            WHERE a.branch.id = :branchId
            ORDER BY a.accountNumber
            """)
    List<Account> findByBranchFetchingCustomer(@Param("branchId") Long branchId);

    // Solusi 2: entity graph di atas derived query.
    @EntityGraph(attributePaths = "customer")
    List<Account> findWithCustomerByBranchIdOrderByAccountNumber(Long branchId);

    // Dipakai endpoint: fetch join ke @ManyToOne aman dipaginasi karena tidak menggandakan baris.
    @Query(value = """
            SELECT a FROM Account a
            JOIN FETCH a.customer
            WHERE a.branch.id = :branchId AND a.status = :status
            """,
            countQuery = """
            SELECT COUNT(a) FROM Account a
            WHERE a.branch.id = :branchId AND a.status = :status
            """)
    Page<Account> findPageByBranch(
            @Param("branchId") Long branchId,
            @Param("status") AccountStatus status,
            Pageable pageable);

    // Pagination di atas fetch join koleksi; perilakunya diteliti di test.
    @Query(value = """
            SELECT a FROM Account a
            LEFT JOIN FETCH a.services
            WHERE a.branch.id = :branchId
            ORDER BY a.accountNumber
            """,
            countQuery = "SELECT COUNT(a) FROM Account a WHERE a.branch.id = :branchId")
    Page<Account> findPageFetchingServices(@Param("branchId") Long branchId, Pageable pageable);
}
