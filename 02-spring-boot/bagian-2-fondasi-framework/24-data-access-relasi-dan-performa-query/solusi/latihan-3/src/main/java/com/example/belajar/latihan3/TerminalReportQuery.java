// File: solusi/latihan-3/src/main/java/com/example/belajar/latihan3/TerminalReportQuery.java
package com.example.belajar.latihan3;

import java.math.BigDecimal;
import java.time.OffsetDateTime;
import java.util.List;
import java.util.Map;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;

@Repository
public class TerminalReportQuery {

    public record Row(String terminalId, long totalCount, long failedCount, BigDecimal successAmount) {
    }

    // Allow-list: kunci dari client, nilai fragmen SQL milik kita.
    private static final Map<String, String> SORTABLE = Map.of(
            "terminalId", "terminal_id",
            "totalCount", "total_count",
            "failedCount", "failed_count",
            "successAmount", "success_amount");

    private final JdbcClient jdbcClient;

    public TerminalReportQuery(JdbcClient jdbcClient) {
        this.jdbcClient = jdbcClient;
    }

    public List<Row> report(OffsetDateTime from, OffsetDateTime to, BigDecimal minAmount, String sortKey, boolean descending) {
        String column = sortKey == null ? null : SORTABLE.get(sortKey);
        if (column == null) {
            throw new IllegalArgumentException("Kolom pengurutan tidak dikenal: " + sortKey);
        }
        // Parameter bernama mengikat nilai input di satu SQL tanpa penggabungan string.
        String sql = """
                SELECT terminal_id,
                       COUNT(*) AS total_count,
                       COUNT(*) FILTER (WHERE status = 'FAILED') AS failed_count,
                       COALESCE(SUM(amount) FILTER (WHERE status = 'SUCCESS'), 0.00)
                           AS success_amount
                FROM atm_transactions
                WHERE occurred_at >= :from AND occurred_at < :to AND amount >= :minAmount
                GROUP BY terminal_id
                ORDER BY %s %s, terminal_id
                """.formatted(column, descending ? "DESC" : "ASC");
        return jdbcClient.sql(sql)
                .param("from", from)
                .param("to", to)
                .param("minAmount", minAmount)
                .query(Row.class)
                .list();
    }
}
