// File: kode/bank-data/src/test/java/com/example/belajar/bankdata/FetchStrategyTest.java
package com.example.belajar.bankdata;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

import com.example.belajar.bankdata.domain.Account;
import com.example.belajar.bankdata.domain.AccountStatus;
import com.example.belajar.bankdata.domain.Customer;
import com.example.belajar.bankdata.repository.AccountRepository;
import com.example.belajar.bankdata.repository.CustomerRepository;
import jakarta.persistence.EntityManager;
import java.sql.SQLException;
import java.util.List;
import org.hibernate.HibernateException;
import org.hibernate.exception.SQLGrammarException;
import org.hibernate.loader.MultipleBagFetchException;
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
class FetchStrategyTest {

    private static final String SCHEMA = PostgresSchemaSupport.newSchemaName();
    private static final long BRANCH = 1L;
    private static final int ACCOUNTS = 5;

    @DynamicPropertySource
    static void configureProperties(DynamicPropertyRegistry registry) {
        PostgresSchemaSupport.registerDatasource(registry, SCHEMA);
    }

    @Autowired private SqlRecorder sql;
    @Autowired private TransactionTemplate transaction;
    @Autowired private EntityManager entityManager;
    @Autowired private AccountRepository accounts;
    @Autowired private CustomerRepository customers;
    @Autowired private JdbcClient jdbc;

    @BeforeAll
    void insertFixtures() {
        BankFixtures.branch(jdbc, BRANCH, "Asia/Jakarta");
        for (int n = 1; n <= ACCOUNTS; n++) {
            BankFixtures.customerWithAccount(jdbc, BRANCH, n);
        }
    }

    @AfterAll
    static void cleanupSchema() throws SQLException {
        PostgresSchemaSupport.dropSchema(SCHEMA);
    }

    @BeforeEach
    void resetRecorder() {
        sql.clear();
    }

    @Test
    void findAllLaluMembacaCustomerMenghasilkanSatuTambahNQuery() {
        inTransaction(() -> accounts.findAll().forEach(a -> a.getCustomer().getFullName()));

        assertEquals(1 + ACCOUNTS, sql.count(), sql.statements()::toString);
    }

    @Test
    void derivedQueryTanpaRencanaFetchJugaNPlusSatu() {
        inTransaction(() -> accounts.findByBranchIdOrderByAccountNumber(BRANCH)
                .forEach(a -> a.getCustomer().getFullName()));

        assertEquals(1 + ACCOUNTS, sql.count());
    }

    @Test
    void fetchJoinMemuatCustomerDalamSatuQuery() {
        inTransaction(() -> accounts.findByBranchFetchingCustomer(BRANCH)
                .forEach(a -> a.getCustomer().getFullName()));

        assertEquals(1, sql.count());
        assertTrue(sql.statements().getFirst().contains(".customers "));
    }

    @Test
    void entityGraphMemuatCustomerDalamSatuQuery() {
        inTransaction(() -> accounts.findWithCustomerByBranchIdOrderByAccountNumber(BRANCH)
                .forEach(a -> a.getCustomer().getFullName()));

        assertEquals(1, sql.count());
    }

    @Test
    void halamanDenganBatchSizeTetapTigaQuery() {
        inTransaction(() -> {
            Page<Account> page = accounts.findPageByBranch(
                    BRANCH, AccountStatus.ACTIVE, PageRequest.of(0, 3, Sort.by("accountNumber")));
            page.forEach(a -> {
                a.getCustomer().getFullName();
                assertEquals(2, a.getServices().size());
            });
        });

        // Halaman, hitungan total, lalu satu query services untuk seluruh isi halaman.
        assertEquals(3, sql.count(), sql.statements()::toString);
        assertTrue(sql.statements().get(2).contains("= any (?)"), sql.statements().get(2));
    }

    @Test
    void paginationDiAtasFetchKoleksiMemakaiSubqueryDiHibernate74() {
        inTransaction(() -> {
            Page<Account> page = accounts.findPageFetchingServices(BRANCH, PageRequest.of(1, 2));
            assertEquals(List.of(BankFixtures.accountNumber(3), BankFixtures.accountNumber(4)),
                    page.map(Account::getAccountNumber).getContent());
            page.forEach(a -> assertEquals(2, a.getServices().size()));
        });

        String select = sql.statements().getFirst();
        assertTrue(select.contains("from (select"), select);
        assertTrue(select.contains("offset ? rows fetch first ? rows only) "), select);
    }

    @Test
    void urutanMenurutKolomKoleksiMemaksaPaginationDiMemoriDanDitolak() {
        RuntimeException error = assertThrows(RuntimeException.class, () -> inTransaction(() -> entityManager
                .createQuery("SELECT c FROM Customer c LEFT JOIN FETCH c.contacts k ORDER BY k.value",
                        Customer.class)
                .setMaxResults(2)
                .getResultList()));

        assertTrue(causeOf(error, HibernateException.class).getMessage()
                .contains("fail_on_pagination_over_collection_fetch"));
    }

    // Perilaku Hibernate 7.4.15. Bila test ini gagal setelah upgrade, baca ulang bagian pagination di materi.
    @Test
    void whereAliasKoleksiYangDiFetchBersamaLimitMenghasilkanSqlRusak() {
        RuntimeException error = assertThrows(RuntimeException.class, () -> inTransaction(() -> entityManager
                .createQuery("""
                        SELECT c FROM Customer c LEFT JOIN FETCH c.contacts k
                        WHERE k.value LIKE '%@example.com' ORDER BY c.cifNumber
                        """, Customer.class)
                .setMaxResults(2)
                .getResultList()));

        assertTrue(causeOf(error, SQLGrammarException.class).getMessage().contains("missing FROM-clause entry"));
    }

    @Test
    void filterLewatExistsTetapBisaDipaginasiDanKoleksiUtuh() {
        inTransaction(() -> {
            List<Customer> result = entityManager
                    .createQuery("""
                            SELECT c FROM Customer c LEFT JOIN FETCH c.contacts
                            WHERE EXISTS (SELECT 1 FROM CustomerContact k
                                          WHERE k.customer = c AND k.value LIKE '%@example.com')
                            ORDER BY c.cifNumber
                            """, Customer.class)
                    .setMaxResults(2)
                    .getResultList();
            assertEquals(2, result.size());
            result.forEach(c -> assertEquals(2, c.getContacts().size()));
        });

        assertEquals(1, sql.count());
    }

    @Test
    void duaListSekaligusDitolakDenganMultipleBagFetchException() {
        RuntimeException error = assertThrows(RuntimeException.class, () -> inTransaction(() -> entityManager
                .createQuery("SELECT c FROM Customer c JOIN FETCH c.accounts JOIN FETCH c.contacts",
                        Customer.class)
                .getResultList()));

        causeOf(error, MultipleBagFetchException.class);
        assertEquals(0, sql.count());
    }

    @Test
    void satuListBersamaSatuSetLolosTetapiIsiListTergandakan() {
        inTransaction(() -> {
            Account account = entityManager
                    .createQuery("""
                            SELECT a FROM Account a
                            JOIN FETCH a.services
                            JOIN FETCH a.customer c
                            JOIN FETCH c.contacts
                            WHERE a.accountNumber = :number
                            """, Account.class)
                    .setParameter("number", BankFixtures.accountNumber(1))
                    .getSingleResult();

            // 2 layanan x 2 kontak = 4 baris SQL. Set membuang duplikat, List tidak.
            assertEquals(2, account.getServices().size());
            assertEquals(4, account.getCustomer().getContacts().size());
        });
    }

    @Test
    void duaQueryMengisiDuaKoleksiTanpaPerkalianBaris() {
        inTransaction(() -> {
            Customer customer = customers.findWithAccountsByCifNumber(BankFixtures.cifNumber(1)).orElseThrow();
            customers.fetchContacts(customer.getId());

            assertEquals(1, customer.getAccounts().size());
            assertEquals(2, customer.getContacts().size());
        });

        assertEquals(2, sql.count(), sql.statements()::toString);
    }

    @Test
    void interfaceProjectionHanyaMemilihKolomYangDiminta() {
        inTransaction(() -> assertEquals(ACCOUNTS,
                customers.findByFullNameStartingWithOrderByFullName("Nasabah Uji").size()));

        String select = sql.statements().getFirst();
        assertTrue(select.contains("full_name"));
        assertFalse(select.contains(".nik") || select.contains("kyc_status"), select);
    }

    private void inTransaction(Runnable action) {
        transaction.executeWithoutResult(status -> action.run());
    }

    private static <T extends Throwable> T causeOf(Throwable error, Class<T> type) {
        for (Throwable cursor = error; cursor != null; cursor = cursor.getCause()) {
            if (type.isInstance(cursor)) {
                return type.cast(cursor);
            }
        }
        throw new AssertionError("Tidak ada " + type.getSimpleName() + " di rantai penyebab", error);
    }
}
