// File: solusi/latihan-4/src/test/java/com/example/belajar/latihan4/Latihan4IndexTest.java
package com.example.belajar.latihan4;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.sql.Connection;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.sql.Statement;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import org.flywaydb.core.Flyway;
import org.junit.jupiter.api.AfterAll;
import org.junit.jupiter.api.Test;

// Tanpa Spring: migration dijalankan bertahap supaya plan sebelum dan sesudah V2+V3 bisa dibandingkan.
class Latihan4IndexTest {

    private static final String SCHEMA = SolutionDb.newSchema();

    private static final String BY_LOAN = """
            EXPLAIN (ANALYZE, BUFFERS)
            SELECT id, due_date, amount, status FROM loan_installments
            WHERE loan_id = md5('loan-7')::uuid
            """;

    private static final String PENDING_DUE = """
            EXPLAIN (ANALYZE, BUFFERS)
            SELECT id, loan_id, due_date, amount FROM loan_installments
            WHERE status = 'PENDING' AND due_date <= DATE '2029-01-01'
            ORDER BY due_date, id
            FETCH FIRST 50 ROWS ONLY
            """;

    @AfterAll
    static void cleanup() throws SQLException {
        SolutionDb.drop(SCHEMA);
    }

    @Test
    void indexV2DanV3MengubahDuaQueryDariSeqScanMenjadiIndexScan() throws Exception {
        migrate("1");
        loadData();

        assertEquals(List.of("loan_installments.loan_id"), foreignKeysWithoutIndex());
        String byLoanBefore = explain(BY_LOAN);
        String pendingBefore = explain(PENDING_DUE);
        assertTrue(byLoanBefore.contains("Seq Scan on loan_installments"), byLoanBefore);
        assertTrue(pendingBefore.contains("Seq Scan on loan_installments"), pendingBefore);
        assertTrue(pendingBefore.contains("Sort Key: due_date, id"), pendingBefore);
        // Query harus benar-benar mengembalikan baris; plan untuk hasil kosong tidak membuktikan apa pun.
        assertTrue(pendingBefore.contains("rows=50.00"), pendingBefore);

        migrate("3");
        execute("ANALYZE loan_installments");

        assertEquals(List.of(), foreignKeysWithoutIndex());
        String byLoanAfter = explain(BY_LOAN);
        String pendingAfter = explain(PENDING_DUE);
        assertTrue(byLoanAfter.contains("Index Scan using idx_loan_installments_loan_id")
                || byLoanAfter.contains("Bitmap Index Scan on idx_loan_installments_loan_id"), byLoanAfter);
        assertFalse(byLoanAfter.contains("Seq Scan"), byLoanAfter);
        assertTrue(pendingAfter.contains("Index Scan using idx_loan_installments_pending_due"), pendingAfter);
        assertTrue(pendingAfter.contains("rows=50.00"), pendingAfter);
        assertFalse(pendingAfter.contains("Sort"), pendingAfter);
        assertFalse(pendingAfter.contains("Seq Scan"), pendingAfter);

        // Kedua index valid, dan yang parsial memang memuat predikatnya.
        assertEquals(List.of("idx_loan_installments_loan_id:true:false",
                        "idx_loan_installments_pending_due:true:true"),
                column("""
                        SELECT i.indexrelid::regclass::text || ':' || i.indisvalid || ':' || (i.indpred IS NOT NULL)
                        FROM pg_index i
                        WHERE i.indrelid = 'loan_installments'::regclass AND NOT i.indisprimary
                        ORDER BY 1
                        """));
    }

    private static void migrate(String target) {
        Flyway.configure()
                .dataSource(SolutionDb.url(SCHEMA), SolutionDb.user(), SolutionDb.password())
                .schemas(SCHEMA)
                .locations("classpath:db/migration")
                .configuration(Map.of("flyway.postgresql.transactional.lock", "false"))
                .target(target)
                .load()
                .migrate();
    }

    // 1.000 pinjaman x 100 angsuran. Hanya dua angsuran terakhir tiap pinjaman yang PENDING (2%).
    private static void loadData() throws SQLException {
        execute("""
                INSERT INTO loans (id, loan_number)
                SELECT md5('loan-' || n)::uuid, 'LN-' || lpad(n::text, 6, '0')
                FROM generate_series(1, 1000) AS n
                """);
        execute("""
                INSERT INTO loan_installments (id, loan_id, due_date, amount, status)
                SELECT md5('inst-' || n || '-' || k)::uuid,
                       md5('loan-' || n)::uuid,
                       DATE '2026-01-01' + (k * 10 + n % 10),
                       1500000.00,
                       CASE WHEN k > 98 THEN 'PENDING' ELSE 'PAID' END
                FROM generate_series(1, 1000) AS n, generate_series(1, 100) AS k
                """);
        execute("ANALYZE loans");
        execute("ANALYZE loan_installments");
    }

    private static List<String> foreignKeysWithoutIndex() throws SQLException {
        return column("""
                SELECT c.conrelid::regclass::text || '.' || a.attname
                FROM pg_constraint c
                JOIN pg_attribute a ON a.attrelid = c.conrelid AND a.attnum = c.conkey[1]
                WHERE c.contype = 'f' AND c.connamespace = current_schema()::regnamespace
                  AND NOT EXISTS (
                      SELECT 1 FROM pg_index i
                      WHERE i.indrelid = c.conrelid AND i.indisvalid AND i.indpred IS NULL
                        AND i.indkey[0] = c.conkey[1])
                ORDER BY 1
                """);
    }

    private static String explain(String sql) throws SQLException {
        String plan = String.join("\n", column(sql));
        System.out.println("=== PLAN\n" + plan);
        return plan;
    }

    private static List<String> column(String sql) throws SQLException {
        List<String> values = new ArrayList<>();
        try (Connection connection = SolutionDb.connect(SCHEMA);
                Statement statement = connection.createStatement();
                ResultSet rows = statement.executeQuery(sql)) {
            while (rows.next()) {
                values.add(rows.getString(1));
            }
        }
        return values;
    }

    private static void execute(String sql) throws SQLException {
        try (Connection connection = SolutionDb.connect(SCHEMA); Statement statement = connection.createStatement()) {
            statement.execute(sql);
        }
    }
}
