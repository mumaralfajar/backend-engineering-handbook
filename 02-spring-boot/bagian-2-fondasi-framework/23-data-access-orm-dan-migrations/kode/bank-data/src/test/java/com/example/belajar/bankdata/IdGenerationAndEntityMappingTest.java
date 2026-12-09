// File: kode/bank-data/src/test/java/com/example/belajar/bankdata/IdGenerationAndEntityMappingTest.java
package com.example.belajar.bankdata;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

import com.example.belajar.bankdata.domain.Account;
import com.example.belajar.bankdata.domain.AccountProductType;
import com.example.belajar.bankdata.domain.Branch;
import com.example.belajar.bankdata.domain.Customer;
import com.example.belajar.bankdata.domain.CustomerKycStatus;
import com.example.belajar.bankdata.repository.AccountRepository;
import com.example.belajar.bankdata.repository.BranchRepository;
import com.example.belajar.bankdata.repository.CustomerRepository;
import com.example.belajar.bankdata.service.AccountService;
import com.example.belajar.bankdata.service.DuplicateAccountException;
import com.example.belajar.bankdata.web.CreateAccountRequest;
import java.math.BigDecimal;
import java.sql.SQLException;
import java.time.Instant;
import java.util.List;
import java.util.UUID;
import org.junit.jupiter.api.AfterAll;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;

@SpringBootTest
class IdGenerationAndEntityMappingTest {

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
    private CustomerRepository customerRepository;

    @Autowired
    private BranchRepository branchRepository;

    @Autowired
    private AccountRepository accountRepository;

    @Autowired
    private AccountService accountService;

    @Test
    void uuidV7TerbentukDenganVersi7DanUrutKronologis() throws InterruptedException {
        Instant t1 = Instant.parse("2026-06-01T01:00:00Z");
        Customer pertama = customerRepository.saveAndFlush(
                new Customer("CIF-20260101", "3171000000000101", "Dewi Lestari", CustomerKycStatus.VERIFIED, t1));
        Thread.sleep(5);
        Customer kedua = customerRepository.saveAndFlush(
                new Customer("CIF-20260102", "3171000000000102", "Hendra Wijaya", CustomerKycStatus.PENDING, t1.plusSeconds(1)));

        assertNotNull(pertama.getId());
        assertNotNull(kedua.getId());
        assertEquals(7, pertama.getId().version());
        assertEquals(7, kedua.getId().version());
        assertTrue(pertama.getId().toString().compareTo(kedua.getId().toString()) < 0);
    }

    @Test
    void presisiBigDecimalNumeric19_2DanTimestampUtcTerjaga() {
        UUID customerId = UUID.fromString("01950100-0000-7000-8000-000000000001");
        BigDecimal saldoPresisi = new BigDecimal("12345678901234.56");
        BigDecimal limitPresisi = new BigDecimal("50000000.25");
        Instant waktuBuka = Instant.parse("2026-06-02T07:30:15Z");

        Account created = accountRepository.saveAndFlush(new Account(
                "9030000099",
                customerId,
                1L,
                AccountProductType.DEPOSIT,
                "IDR",
                saldoPresisi,
                limitPresisi,
                waktuBuka));

        Account reloaded = accountRepository.findById(created.getId()).orElseThrow();
        assertEquals(0, saldoPresisi.compareTo(reloaded.getBalance()));
        assertEquals(2, reloaded.getBalance().scale());
        assertEquals(0, limitPresisi.compareTo(reloaded.getDailyTransferLimit()));
        assertEquals(waktuBuka, reloaded.getOpenedAt());
    }

    @Test
    void uniqueConstraintNikDanNomorRekeningMenghasilkanKonflik() {
        UUID customerId = UUID.fromString("01950100-0000-7000-8000-000000000001");
        CreateAccountRequest duplicateAcc = new CreateAccountRequest(
                "9010000017",
                customerId,
                1L,
                AccountProductType.SAVINGS,
                new BigDecimal("100000.00"),
                new BigDecimal("10000000.00"));
        assertThrows(DuplicateAccountException.class, () -> accountService.openAccount(duplicateAcc));

        DataIntegrityViolationException nikEx = assertThrows(DataIntegrityViolationException.class, () ->
                customerRepository.saveAndFlush(new Customer(
                        "CIF-20269999",
                        "3171000000000001",
                        "Duplikat NIK",
                        CustomerKycStatus.PENDING,
                        Instant.now())));
        assertTrue(nikEx.getMostSpecificCause() instanceof SQLException sqlEx && "23505".equals(sqlEx.getSQLState()));
    }

    @Test
    void sequenceStrategyMenghasilkanIdBerurutanUntukInsertBeberapaCabang() {
        Instant now = Instant.parse("2026-06-03T02:00:00Z");
        List<Branch> saved = branchRepository.saveAllAndFlush(List.of(
                new Branch("BDG-01", "Cabang Bandung Asia Afrika", "Bandung", "Asia/Jakarta", now),
                new Branch("DPS-01", "Cabang Denpasar Renon", "Denpasar", "Asia/Makassar", now),
                new Branch("JAY-01", "Cabang Jayapura", "Jayapura", "Asia/Jayapura", now)));

        assertEquals(3, saved.size());
        assertTrue(saved.get(0).getId() < saved.get(1).getId());
        assertTrue(saved.get(1).getId() < saved.get(2).getId());
    }
}
