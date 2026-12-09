// File: solusi/latihan-2/src/main/java/com/example/belajar/latihan2/LoanRepository.java
package com.example.belajar.latihan2;

import java.util.List;
import java.util.UUID;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface LoanRepository extends JpaRepository<Loan, UUID> {

    // Naif: borrower dimuat satu per satu saat disentuh (N+1).
    List<Loan> findByStatusOrderByLoanNumber(LoanStatus status);

    // Solusi 1: fetch join.
    @Query("SELECT l FROM Loan l JOIN FETCH l.borrower WHERE l.status = :status ORDER BY l.loanNumber")
    List<Loan> findWithBorrowerByFetchJoin(@Param("status") LoanStatus status);

    // Solusi 2: entity graph.
    @EntityGraph(attributePaths = "borrower")
    List<Loan> findWithBorrowerByStatusOrderByLoanNumber(LoanStatus status);

    // Halaman: borrower lewat fetch join (aman, tidak menggandakan baris); collaterals lewat @BatchSize.
    @Query(value = "SELECT l FROM Loan l JOIN FETCH l.borrower WHERE l.status = :status",
            countQuery = "SELECT COUNT(l) FROM Loan l WHERE l.status = :status")
    Page<Loan> findPageByStatus(@Param("status") LoanStatus status, Pageable pageable);

    // Menguji pagination di atas fetch join koleksi. Aman selama ORDER BY memakai kolom milik Loan.
    @Query(value = "SELECT l FROM Loan l LEFT JOIN FETCH l.collaterals WHERE l.status = :status",
            countQuery = "SELECT COUNT(l) FROM Loan l WHERE l.status = :status")
    Page<Loan> findPageFetchingCollaterals(@Param("status") LoanStatus status, Pageable pageable);
}
