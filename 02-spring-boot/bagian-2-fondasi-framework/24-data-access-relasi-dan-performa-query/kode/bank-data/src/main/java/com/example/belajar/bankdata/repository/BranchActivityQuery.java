// File: kode/bank-data/src/main/java/com/example/belajar/bankdata/repository/BranchActivityQuery.java
package com.example.belajar.bankdata.repository;

import java.time.Instant;
import java.time.ZoneOffset;
import java.util.List;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;

// Laporan agregat ditulis dalam SQL: kolom yang dipilih, FILTER, dan window function terlihat apa adanya.
// Nama tabel tanpa schema: JdbcClient mengikuti currentSchema koneksi, bukan hibernate.default_schema.
@Repository
public class BranchActivityQuery {

    private static final String SQL = """
            SELECT a.account_number,
                   c.full_name AS customer_name,
                   COUNT(e.id) AS entry_count,
                   COALESCE(SUM(e.amount) FILTER (WHERE e.direction = 'CREDIT'), 0.00) AS total_credit,
                   COALESCE(SUM(e.amount) FILTER (WHERE e.direction = 'DEBIT'), 0.00) AS total_debit,
                   SUM(COUNT(e.id)) OVER () AS branch_entry_count
            FROM accounts a
            JOIN customers c ON c.id = a.customer_id
            LEFT JOIN account_entries e
                   ON e.account_id = a.id AND e.posted_at >= :from AND e.posted_at < :to
            WHERE a.branch_id = :branchId
            GROUP BY a.id, a.account_number, c.full_name
            ORDER BY %s %s, a.account_number
            LIMIT :limit
            """;

    private final JdbcClient jdbcClient;

    public BranchActivityQuery(JdbcClient jdbcClient) {
        this.jdbcClient = jdbcClient;
    }

    public List<BranchActivityRow> find(
            long branchId, Instant from, Instant to, ReportSort sort, SortDirection direction, int limit) {
        // Yang disisipkan ke teks SQL hanya konstanta milik enum. Nilai dari client dikirim sebagai parameter.
        return jdbcClient.sql(SQL.formatted(sort.column(), direction.keyword()))
                .param("branchId", branchId)
                // OffsetDateTime adalah pasangan JDBC untuk TIMESTAMPTZ.
                .param("from", from.atOffset(ZoneOffset.UTC))
                .param("to", to.atOffset(ZoneOffset.UTC))
                .param("limit", limit)
                .query(BranchActivityRow.class)
                .list();
    }
}
