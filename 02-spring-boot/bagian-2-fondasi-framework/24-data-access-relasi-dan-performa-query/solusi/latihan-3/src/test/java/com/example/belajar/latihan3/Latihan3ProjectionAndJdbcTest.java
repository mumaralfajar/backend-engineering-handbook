// File: solusi/latihan-3/src/test/java/com/example/belajar/latihan3/Latihan3ProjectionAndJdbcTest.java
package com.example.belajar.latihan3;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertInstanceOf;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.math.BigDecimal;
import java.sql.SQLException;
import java.time.OffsetDateTime;
import java.util.List;
import org.springframework.dao.InvalidDataAccessApiUsageException;
import org.junit.jupiter.api.AfterAll;
import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.TestInstance;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.context.annotation.Import;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.transaction.support.TransactionTemplate;

@SpringBootTest
@Import(SqlRecorder.class)
@TestInstance(TestInstance.Lifecycle.PER_CLASS)
class Latihan3ProjectionAndJdbcTest {

    private static final String SCHEMA = SolutionDb.newSchema();
    private static final OffsetDateTime FROM = OffsetDateTime.parse("2026-06-01T00:00:00Z");
    private static final OffsetDateTime TO = OffsetDateTime.parse("2026-07-01T00:00:00Z");

    @DynamicPropertySource
    static void registerProps(DynamicPropertyRegistry registry) {
        SolutionDb.register(registry, SCHEMA);
    }

    @AfterAll
    static void cleanup() throws SQLException {
        SolutionDb.drop(SCHEMA);
    }

    @Autowired private SqlRecorder sql;
    @Autowired private TransactionTemplate transaction;
    @Autowired private AtmTransactionRepository repository;
    @Autowired private TerminalReportQuery report;
    @Autowired private JdbcClient jdbc;

    @BeforeAll
    void insertFixtures() {
        // T-A: 2 sukses (100.000 dan 500.000) + 1 gagal; T-B: 1 sukses (300.000); satu baris di luar rentang.
        insert("T-A", "R-1", "100000.00", "SUCCESS", "2026-06-10T01:00:00Z");
        insert("T-A", "R-2", "500000.00", "SUCCESS", "2026-06-11T01:00:00Z");
        insert("T-A", "R-3", "200000.00", "FAILED", "2026-06-12T01:00:00Z");
        insert("T-B", "R-4", "300000.00", "SUCCESS", "2026-06-13T01:00:00Z");
        insert("T-B", "R-5", "999999.00", "SUCCESS", "2026-05-31T23:59:59Z");
    }

    @BeforeEach
    void resetRecorder() {
        sql.clear();
    }

    @Test
    void interfaceProjectionHanyaMengambilKolomYangDiminta() {
        List<AtmTransactionView> rows = transaction.execute(
                status -> repository.findByTerminalIdOrderByOccurredAtDesc("T-A"));

        assertEquals(List.of("R-3", "R-2", "R-1"), rows.stream().map(AtmTransactionView::getReferenceNumber).toList());
        assertEquals(AtmStatus.FAILED, rows.getFirst().getStatus());
        String select = sql.statements().getFirst();
        assertTrue(select.contains("reference_number") && select.contains("amount"), select);
        assertFalse(select.contains("terminal_id,") || select.contains("id,"), select);
    }

    @Test
    void recordProjectionMengagregasiDiDatabase() {
        List<TerminalTotal> totals = transaction.execute(status -> repository.totalsByStatus(AtmStatus.SUCCESS));

        assertEquals(List.of(
                new TerminalTotal("T-A", 2, new BigDecimal("600000.00")),
                new TerminalTotal("T-B", 2, new BigDecimal("1299999.00"))), totals);
    }

    @Test
    void jdbcClientMenghitungLaporanDenganParameterBernama() {
        List<TerminalReportQuery.Row> rows = report.report(FROM, TO, new BigDecimal("150000.00"), "terminalId", false);

        // Minimal 150.000: R-1 tersaring. T-A sisa R-2 (sukses) dan R-3 (gagal); T-B sisa R-4.
        assertEquals(List.of(
                new TerminalReportQuery.Row("T-A", 2, 1, new BigDecimal("500000.00")),
                new TerminalReportQuery.Row("T-B", 1, 0, new BigDecimal("300000.00"))), rows);
    }

    @Test
    void urutanDiambilDariAllowListDanArahDipatuhi() {
        List<String> byAmountDesc = report.report(FROM, TO, BigDecimal.ONE, "successAmount", true)
                .stream().map(TerminalReportQuery.Row::terminalId).toList();

        assertEquals(List.of("T-A", "T-B"), byAmountDesc);
        assertEquals(List.of("T-B", "T-A"), report.report(FROM, TO, BigDecimal.ONE, "failedCount", false)
                .stream().map(TerminalReportQuery.Row::terminalId).toList());
    }

    @Test
    void kunciPengurutanDiLuarAllowListDitolakSebelumSqlDibuat() {
        InvalidDataAccessApiUsageException nullError = assertThrows(InvalidDataAccessApiUsageException.class,
                () -> report.report(FROM, TO, BigDecimal.ONE, null, false));
        assertInstanceOf(IllegalArgumentException.class, nullError.getCause());
        for (String key : List.of("nik", "terminal_id; DROP TABLE atm_transactions", "", "TOTALCOUNT")) {
            InvalidDataAccessApiUsageException error = assertThrows(InvalidDataAccessApiUsageException.class,
                    () -> report.report(FROM, TO, BigDecimal.ONE, key, false), key);
            assertInstanceOf(IllegalArgumentException.class, error.getCause(), key);
        }
        assertEquals(5L, jdbc.sql("SELECT COUNT(*) FROM atm_transactions").query(Long.class).single());
    }

    private void insert(String terminal, String reference, String amount, String status, String at) {
        jdbc.sql("""
                INSERT INTO atm_transactions (id, terminal_id, reference_number, amount, status, occurred_at)
                VALUES (gen_random_uuid(), :terminal, :reference, CAST(:amount AS numeric), :status,
                        CAST(:at AS timestamptz))
                """)
                .param("terminal", terminal).param("reference", reference).param("amount", amount)
                .param("status", status).param("at", at).update();
    }
}
