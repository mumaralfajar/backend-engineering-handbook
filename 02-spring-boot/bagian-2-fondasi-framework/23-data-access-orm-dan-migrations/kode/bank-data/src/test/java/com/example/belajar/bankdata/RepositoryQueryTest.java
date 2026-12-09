// File: kode/bank-data/src/test/java/com/example/belajar/bankdata/RepositoryQueryTest.java
package com.example.belajar.bankdata;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

import com.example.belajar.bankdata.domain.Account;
import com.example.belajar.bankdata.domain.AccountProductType;
import com.example.belajar.bankdata.domain.AccountStatus;
import com.example.belajar.bankdata.repository.AccountRepository;
import com.example.belajar.bankdata.repository.AccountSummaryView;
import java.math.BigDecimal;
import java.sql.SQLException;
import java.time.Instant;
import java.util.List;
import java.util.UUID;
import org.junit.jupiter.api.AfterAll;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.TransactionDefinition;
import org.springframework.transaction.support.TransactionTemplate;

@SpringBootTest
class RepositoryQueryTest {

    private static final String SCHEMA = PostgresSchemaSupport.newSchemaName();

    @DynamicPropertySource
    static void configureProperties(DynamicPropertyRegistry registry) {
        PostgresSchemaSupport.register(registry, SCHEMA);
    }

    @AfterAll
    static void cleanupSchema() throws SQLException {
        PostgresSchemaSupport.dropSchema(SCHEMA);
    }

    @Autowired
    private AccountRepository accountRepository;

    @Autowired
    private TransactionTemplate transactionTemplate;

    @Autowired
    private PlatformTransactionManager transactionManager;

    @Autowired
    private JdbcTemplate jdbcTemplate;

    @Test
    void derivedQueryMenemukanRekeningAktifMilikNasabah() {
        UUID customerId = UUID.fromString("01950100-0000-7000-8000-000000000001");

        assertTrue(accountRepository.existsByAccountNumber("9010000017"));
        List<Account> accounts = accountRepository.findByCustomerIdAndStatusOrderByOpenedAtDesc(customerId, AccountStatus.ACTIVE);
        assertFalse(accounts.isEmpty());
        assertEquals("9010000017", accounts.getFirst().getAccountNumber());
    }

    @Test
    void jpqlConstructorProjectionMengembalikanDtoRingkas() {
        List<AccountSummaryView> views = accountRepository.findSummariesByBranchAndStatus(1L, AccountStatus.ACTIVE);

        assertEquals(1, views.size());
        AccountSummaryView view = views.getFirst();
        assertEquals("9010000017", view.accountNumber());
        assertEquals(AccountProductType.SAVINGS, view.productType());
    }

    @Test
    void jpqlAggregateMenghitungTotalSaldoAktifNasabah() {
        UUID customerId = UUID.fromString("01950100-0000-7000-8000-000000000001");

        transactionTemplate.executeWithoutResult(tx -> {
            tx.setRollbackOnly();
            simpanRekeningBeku("9050000011", customerId, AccountProductType.SAVINGS);

            // Saldo rekening beku tidak ikut dijumlahkan.
            assertEquals(new BigDecimal("15000000.00"), accountRepository.sumActiveBalanceByCustomerId(customerId));
        });
    }

    @Test
    void modifyingDenganClearAutomaticallyMenyegarkanFirstLevelCache() {
        BigDecimal newLimit = new BigDecimal("75000000.00");
        Instant now = Instant.parse("2026-06-05T10:00:00Z");

        Account reloadedInSameTx = transactionTemplate.execute(status -> {
            status.setRollbackOnly();
            simpanRekeningBeku("9050000029",
                    UUID.fromString("01950100-0000-7000-8000-000000000002"), AccountProductType.GIRO);
            Account before = accountRepository.findByAccountNumber("9020000015").orElseThrow();
            assertEquals(0, new BigDecimal("50000000.00").compareTo(before.getDailyTransferLimit()));

            int updatedCount = accountRepository.updateDailyLimitByProductType(
                    AccountProductType.GIRO,
                    newLimit,
                    now);
            assertEquals(1, updatedCount);
            assertEquals(new BigDecimal("1000000.00"),
                    accountRepository.findByAccountNumber("9050000029").orElseThrow().getDailyTransferLimit());

            // Karena @Modifying(clearAutomatically = true), pemanggilan berikutnya membaca nilai terbaru dari DB.
            return accountRepository.findByAccountNumber("9020000015").orElseThrow();
        });

        assertEquals(0, newLimit.compareTo(reloadedInSameTx.getDailyTransferLimit()));
    }

    @Test
    void tanpaLockingUpdateDirtyCheckingMenimpaKreditTransaksiLain() {
        TransactionTemplate transaksiLain = new TransactionTemplate(transactionManager);
        transaksiLain.setPropagationBehavior(TransactionDefinition.PROPAGATION_REQUIRES_NEW);
        Instant now = Instant.parse("2026-06-05T11:00:00Z");
        String saldoSql = "SELECT balance FROM accounts WHERE account_number = '9010000017'";

        try {
            transactionTemplate.executeWithoutResult(a -> {
                Account dibacaA = accountRepository.findByAccountNumber("9010000017").orElseThrow();
                // Transaksi B mengkredit dan commit selagi transaksi A masih terbuka.
                transaksiLain.executeWithoutResult(b -> accountRepository
                        .findByAccountNumber("9010000017").orElseThrow()
                        .credit(new BigDecimal("500000.00"), now));
                assertEquals(new BigDecimal("15500000.00"),
                        jdbcTemplate.queryForObject(saldoSql, BigDecimal.class));
                // A hanya mengubah batas transfer, tetapi UPDATE-nya ikut menulis saldo lama.
                dibacaA.updateDailyTransferLimit(new BigDecimal("30000000.00"), now);
            });

            // Kredit Rp500.000 milik B hilang tanpa error apa pun.
            assertEquals(new BigDecimal("15000000.00"), jdbcTemplate.queryForObject(saldoSql, BigDecimal.class));
        } finally {
            jdbcTemplate.update("""
                    UPDATE accounts SET balance = 15000000.00, daily_transfer_limit = 25000000.00
                    WHERE account_number = '9010000017'
                    """);
        }
    }

    @Test
    void nativeSqlQueryMengembalikanRekeningSaldoTinggi() {
        List<String> numbers = accountRepository.findHighBalanceAccountNumbersNative(new BigDecimal("10000000.00"));

        assertTrue(numbers.contains("9010000017"));
        assertFalse(numbers.contains("9020000015"));
    }

    private void simpanRekeningBeku(String accountNumber, UUID customerId, AccountProductType productType) {
        Instant now = Instant.parse("2026-06-05T09:00:00Z");
        Account account = new Account(accountNumber, customerId, 1L, productType, "IDR",
                new BigDecimal("9000000.00"), new BigDecimal("1000000.00"), now);
        account.freeze(now);
        accountRepository.saveAndFlush(account);
    }
}
