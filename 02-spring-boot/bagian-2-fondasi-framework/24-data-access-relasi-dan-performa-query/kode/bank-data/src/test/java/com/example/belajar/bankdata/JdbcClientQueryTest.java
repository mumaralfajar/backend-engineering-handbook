// File: kode/bank-data/src/test/java/com/example/belajar/bankdata/JdbcClientQueryTest.java
package com.example.belajar.bankdata;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;

import com.example.belajar.bankdata.repository.AccountRepository;
import com.example.belajar.bankdata.repository.BranchActivityQuery;
import com.example.belajar.bankdata.repository.BranchActivityRow;
import com.example.belajar.bankdata.repository.ReportSort;
import com.example.belajar.bankdata.repository.SortDirection;
import jakarta.persistence.EntityManager;
import java.math.BigDecimal;
import java.sql.SQLException;
import java.time.Instant;
import java.util.List;
import java.util.UUID;
import org.junit.jupiter.api.AfterAll;
import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.TestInstance;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.dao.DataAccessException;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.transaction.support.TransactionTemplate;

@SpringBootTest
@TestInstance(TestInstance.Lifecycle.PER_CLASS)
class JdbcClientQueryTest {

    private static final String SCHEMA = PostgresSchemaSupport.newSchemaName();
    private static final Instant FROM = Instant.parse("2026-01-01T00:00:00Z");
    private static final Instant TO = Instant.parse("2027-01-01T00:00:00Z");

    @DynamicPropertySource
    static void configureProperties(DynamicPropertyRegistry registry) {
        PostgresSchemaSupport.registerDatasource(registry, SCHEMA);
    }

    @Autowired private BranchActivityQuery query;
    @Autowired private JdbcClient jdbc;
    @Autowired private TransactionTemplate transaction;
    @Autowired private EntityManager entityManager;
    @Autowired private AccountRepository accounts;

    @BeforeAll
    void insertFixtures() {
        BankFixtures.branch(jdbc, 1L, "Asia/Jakarta");
        UUID first = BankFixtures.customerWithAccount(jdbc, 1L, 1);
        UUID second = BankFixtures.customerWithAccount(jdbc, 1L, 2);
        BankFixtures.customerWithAccount(jdbc, 1L, 3);
        BankFixtures.entry(jdbc, first, "A-1", "CREDIT", "100.00", "2026-03-01T00:00:00Z");
        BankFixtures.entry(jdbc, second, "B-1", "CREDIT", "900.00", "2026-03-01T00:00:00Z");
        BankFixtures.entry(jdbc, second, "B-2", "DEBIT", "50.00", "2026-03-02T00:00:00Z");
        // Di luar rentang laporan.
        BankFixtures.entry(jdbc, first, "A-0", "CREDIT", "7777.00", "2025-12-31T23:59:59Z");
    }

    @AfterAll
    static void cleanupSchema() throws SQLException {
        PostgresSchemaSupport.dropSchema(SCHEMA);
    }

    @Test
    void laporanMenjumlahkanPerRekeningDanMengurutkanSesuaiAllowList() {
        List<BranchActivityRow> rows =
                query.find(1L, FROM, TO, ReportSort.TOTAL_CREDIT, SortDirection.DESC, 10);

        assertEquals(List.of(number(2), number(1), number(3)),
                rows.stream().map(BranchActivityRow::accountNumber).toList());
        assertEquals(new BigDecimal("900.00"), rows.getFirst().totalCredit());
        assertEquals(new BigDecimal("50.00"), rows.getFirst().totalDebit());
        assertEquals(new BigDecimal("100.00"), rows.get(1).totalCredit());
        assertEquals(new BigDecimal("0.00"), rows.get(2).totalDebit());
        // Window function dihitung sebelum LIMIT, jadi total cabang tidak ikut terpotong.
        assertEquals(3, query.find(1L, FROM, TO, ReportSort.ACCOUNT_NUMBER, SortDirection.ASC, 1)
                .getFirst().branchEntryCount());
    }

    @Test
    void setiapPilihanAllowListMenghasilkanSqlYangSah() {
        for (ReportSort sort : ReportSort.values()) {
            for (SortDirection direction : SortDirection.values()) {
                assertEquals(3, query.find(1L, FROM, TO, sort, direction, 10).size(), sort + " " + direction);
            }
        }
    }

    @Test
    void parameterBernamaDiOrderByHanyaMengurutkanMenurutKonstanta() {
        List<String> numbers = jdbc.sql("SELECT account_number FROM accounts ORDER BY :sort DESC")
                .param("sort", "account_number")
                .query(String.class)
                .list();

        // Nilai terikat sebagai teks konstan, jadi urutan DESC yang diharapkan tidak terjadi.
        assertEquals(List.of(number(1), number(2), number(3)), numbers);
    }

    @Test
    void menyambungInputKeOrderByMembocorkanDataLain() {
        // Penyerang bertanya "apakah digit pertama NIK adalah 3?" lewat urutan hasil.
        assertEquals(List.of(number(1), number(2), number(3)), unsafeSorted(guess("3")));
        assertEquals(List.of(number(3), number(2), number(1)), unsafeSorted(guess("9")));
    }

    @Test
    void instantTidakBisaDikirimLangsungLewatDriverPostgresql() {
        assertThrows(DataAccessException.class, () -> jdbc
                .sql("SELECT COUNT(*) FROM account_entries WHERE posted_at < :to")
                .param("to", TO)
                .query(Long.class)
                .single());
    }

    @Test
    void jdbcClientTidakMelihatPerubahanEntityYangBelumDiFlush() {
        transaction.executeWithoutResult(status -> {
            accounts.findByAccountNumber(number(1)).orElseThrow()
                    .updateDailyTransferLimit(new BigDecimal("1.00"), FROM);

            BigDecimal beforeFlush = limitOfFirstAccount();
            entityManager.flush();
            BigDecimal afterFlush = limitOfFirstAccount();

            assertEquals(new BigDecimal("25000000.00"), beforeFlush);
            assertEquals(new BigDecimal("1.00"), afterFlush);
            status.setRollbackOnly();
        });
    }

    private BigDecimal limitOfFirstAccount() {
        return jdbc.sql("SELECT daily_transfer_limit FROM accounts WHERE account_number = :number")
                .param("number", number(1))
                .query(BigDecimal.class)
                .single();
    }

    // SENGAJA SALAH: input menjadi bagian teks SQL.
    private List<String> unsafeSorted(String orderBy) {
        return jdbc.sql("SELECT account_number FROM accounts a ORDER BY " + orderBy)
                .query(String.class)
                .list();
    }

    private static String guess(String digit) {
        return "CASE WHEN (SELECT left(nik, 1) FROM customers ORDER BY cif_number LIMIT 1) = '" + digit
                + "' THEN a.account_number END ASC, a.account_number DESC";
    }

    private static String number(int n) {
        return BankFixtures.accountNumber(n);
    }
}
