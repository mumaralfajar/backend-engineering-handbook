// File: solusi/latihan-2/src/test/java/com/example/belajar/latihan2/Latihan2QueryCountTest.java
package com.example.belajar.latihan2;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

import jakarta.persistence.EntityManager;
import java.sql.SQLException;
import java.util.UUID;
import org.junit.jupiter.api.AfterAll;
import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.TestInstance;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.context.annotation.Import;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Sort;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.transaction.support.TransactionTemplate;

@SpringBootTest
@Import(SqlRecorder.class)
@TestInstance(TestInstance.Lifecycle.PER_CLASS)
class Latihan2QueryCountTest {

    private static final String SCHEMA = SolutionDb.newSchema();
    private static final int LOANS = 6;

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
    @Autowired private EntityManager entityManager;
    @Autowired private LoanRepository loans;
    @Autowired private JdbcClient jdbc;

    @BeforeAll
    void insertFixtures() {
        // Satu peminjam per pinjaman, dua agunan per pinjaman.
        for (int n = 1; n <= LOANS; n++) {
            UUID borrower = new UUID(1L, n);
            UUID loan = new UUID(2L, n);
            jdbc.sql("INSERT INTO borrowers VALUES (:id, :cif, :name)")
                    .param("id", borrower).param("cif", "CIF-5%07d".formatted(n))
                    .param("name", "Peminjam %d".formatted(n)).update();
            jdbc.sql("INSERT INTO loans VALUES (:id, :number, :borrower, 1000000.00, 'ACTIVE')")
                    .param("id", loan).param("number", "LN-%04d".formatted(n)).param("borrower", borrower).update();
            for (int k = 1; k <= 2; k++) {
                jdbc.sql("INSERT INTO collaterals VALUES (gen_random_uuid(), :loan, :text)")
                        .param("loan", loan).param("text", "Agunan %d-%d".formatted(n, k)).update();
            }
        }
    }

    @BeforeEach
    void resetRecorder() {
        sql.clear();
    }

    @Test
    void versiNaifNPlusSatu() {
        inTransaction(() -> loans.findByStatusOrderByLoanNumber(LoanStatus.ACTIVE)
                .forEach(loan -> loan.getBorrower().getFullName()));

        assertEquals(1 + LOANS, sql.count(), sql.statements()::toString);
    }

    @Test
    void fetchJoinSatuQuery() {
        inTransaction(() -> loans.findWithBorrowerByFetchJoin(LoanStatus.ACTIVE)
                .forEach(loan -> loan.getBorrower().getFullName()));

        assertEquals(1, sql.count(), sql.statements()::toString);
    }

    @Test
    void entityGraphSatuQuery() {
        inTransaction(() -> loans.findWithBorrowerByStatusOrderByLoanNumber(LoanStatus.ACTIVE)
                .forEach(loan -> loan.getBorrower().getFullName()));

        assertEquals(1, sql.count(), sql.statements()::toString);
    }

    @Test
    void halamanDenganAgunanBerkelompokTigaQuery() {
        inTransaction(() -> {
            Page<Loan> page = loans.findPageByStatus(
                    LoanStatus.ACTIVE, PageRequest.of(0, 4, Sort.by("loanNumber")));
            page.forEach(loan -> {
                loan.getBorrower().getFullName();
                assertEquals(2, loan.getCollaterals().size());
            });
        });

        // Halaman, hitungan total, satu query untuk seluruh agunan di halaman itu.
        assertEquals(3, sql.count(), sql.statements()::toString);
        assertTrue(sql.statements().get(2).contains("= any (?)"), sql.statements().get(2));
    }

    @Test
    void fetchJoinKoleksiDenganPaginationMemakaiSubqueryBilaUrutanPakaiKolomInduk() {
        inTransaction(() -> {
            Page<Loan> page = loans.findPageFetchingCollaterals(
                    LoanStatus.ACTIVE, PageRequest.of(0, 2, Sort.by("loanNumber")));
            assertEquals(2, page.getContent().size());
            page.forEach(loan -> assertEquals(2, loan.getCollaterals().size()));
        });

        assertTrue(sql.statements().getFirst().contains("from (select"), sql.statements().getFirst());
    }

    @Test
    void urutanMenurutKolomKoleksiDitolakKarenaPaginationDiMemori() {
        RuntimeException error = assertThrows(RuntimeException.class, () -> inTransaction(() -> entityManager
                .createQuery("SELECT l FROM Loan l LEFT JOIN FETCH l.collaterals c ORDER BY c.description",
                        Loan.class)
                .setMaxResults(2)
                .getResultList()));

        Throwable cursor = error;
        while (cursor.getCause() != null && !String.valueOf(cursor.getMessage())
                .contains("fail_on_pagination_over_collection_fetch")) {
            cursor = cursor.getCause();
        }
        assertTrue(String.valueOf(cursor.getMessage()).contains("fail_on_pagination_over_collection_fetch"));
    }

    private void inTransaction(Runnable action) {
        transaction.executeWithoutResult(status -> action.run());
    }
}
