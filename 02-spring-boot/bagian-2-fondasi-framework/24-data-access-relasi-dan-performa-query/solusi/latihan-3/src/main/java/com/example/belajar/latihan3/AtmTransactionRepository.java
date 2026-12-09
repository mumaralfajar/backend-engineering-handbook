// File: solusi/latihan-3/src/main/java/com/example/belajar/latihan3/AtmTransactionRepository.java
package com.example.belajar.latihan3;

import java.util.List;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface AtmTransactionRepository extends JpaRepository<AtmTransaction, UUID> {

    // Interface projection: hanya kolom yang punya getter di AtmTransactionView yang di-SELECT.
    List<AtmTransactionView> findByTerminalIdOrderByOccurredAtDesc(String terminalId);

    // Record projection lewat constructor expression JPQL.
    @Query("""
            SELECT new com.example.belajar.latihan3.TerminalTotal(t.terminalId, COUNT(t), COALESCE(SUM(t.amount), 0))
            FROM AtmTransaction t
            WHERE t.status = :status
            GROUP BY t.terminalId
            ORDER BY t.terminalId
            """)
    List<TerminalTotal> totalsByStatus(@Param("status") AtmStatus status);
}
