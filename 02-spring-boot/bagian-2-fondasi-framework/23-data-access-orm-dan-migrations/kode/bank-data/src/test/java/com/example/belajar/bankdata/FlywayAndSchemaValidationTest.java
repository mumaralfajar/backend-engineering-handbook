// File: kode/bank-data/src/test/java/com/example/belajar/bankdata/FlywayAndSchemaValidationTest.java
package com.example.belajar.bankdata;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

import com.example.belajar.bankdata.domain.Branch;
import com.example.belajar.bankdata.repository.AccountRepository;
import com.example.belajar.bankdata.repository.BranchRepository;
import com.example.belajar.bankdata.repository.CustomerRepository;
import java.math.BigDecimal;
import java.sql.SQLException;
import java.time.Instant;
import java.util.List;
import java.util.UUID;
import javax.sql.DataSource;
import org.flywaydb.core.Flyway;
import org.junit.jupiter.api.AfterAll;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.core.io.ClassPathResource;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.datasource.init.ResourceDatabasePopulator;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;

@SpringBootTest
class FlywayAndSchemaValidationTest {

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
    private Flyway flyway;

    @Autowired
    private JdbcTemplate jdbcTemplate;

    @Autowired
    private DataSource dataSource;

    @Autowired
    private BranchRepository branchRepository;

    @Autowired
    private CustomerRepository customerRepository;

    @Autowired
    private AccountRepository accountRepository;

    @Test
    void flywayMenerapkanV1V2DanRepeatableSeedDalamUrutanBenar() {
        List<String> versions = jdbcTemplate.queryForList(
                "SELECT COALESCE(version, 'R') FROM flyway_schema_history WHERE success = true AND type = 'SQL' ORDER BY installed_rank",
                String.class);

        assertEquals(List.of("1", "2", "R"), versions);
        assertTrue(branchRepository.findByCode("JKT-01").isPresent());
        assertTrue(branchRepository.findByCode("MKS-01").isPresent());
        assertTrue(customerRepository.findByCifNumber("CIF-20260001").isPresent());
        assertTrue(accountRepository.findByAccountNumber("9010000017").isPresent());
    }

    @Test
    void skripSeedAmanDijalankanUlangTanpaMenimpaDataAtauMemundurkanSequence() {
        long branchesBefore = branchRepository.count();
        long customersBefore = customerRepository.count();
        long accountsBefore = accountRepository.count();
        // Simulasikan data yang sudah berubah dan sequence yang sudah maju sejak seed pertama.
        jdbcTemplate.update("UPDATE accounts SET balance = 123.45 WHERE account_number = '9010000017'");
        Long sequenceBefore = jdbcTemplate.queryForObject("SELECT setval('branches_seq', 501, true)", Long.class);

        try {
            // flyway.migrate() tidak menjalankan ulang R__ selama checksum-nya sama,
            // jadi isi skripnya dieksekusi langsung.
            assertEquals(0, flyway.migrate().migrationsExecuted);
            new ResourceDatabasePopulator(new ClassPathResource("db/seed/R__seed_dev_reference.sql"))
                    .execute(dataSource);

            assertEquals(branchesBefore, branchRepository.count());
            assertEquals(customersBefore, customerRepository.count());
            assertEquals(accountsBefore, accountRepository.count());
            assertEquals(new BigDecimal("123.45"),
                    accountRepository.findByAccountNumber("9010000017").orElseThrow().getBalance());
            assertEquals(sequenceBefore,
                    jdbcTemplate.queryForObject("SELECT last_value FROM branches_seq", Long.class));
        } finally {
            jdbcTemplate.update("UPDATE accounts SET balance = 15000000.00 WHERE account_number = '9010000017'");
        }
    }

    @Test
    void databaseCheckConstraintMenolakSaldoNegatifWalauLewatSqlMentah() {
        UUID existingCustomerId = UUID.fromString("01950100-0000-7000-8000-000000000001");
        DataIntegrityViolationException ex = assertThrows(DataIntegrityViolationException.class, () ->
                jdbcTemplate.update(
                        """
                        INSERT INTO accounts (id, account_number, customer_id, branch_id, product_type, currency, balance, status, opened_at, updated_at)
                        VALUES (?, '9099999999', ?, 1, 'SAVINGS', 'IDR', -100.00, 'ACTIVE', NOW(), NOW())
                        """,
                        UUID.randomUUID(),
                        existingCustomerId));

        assertTrue(ex.getMostSpecificCause() instanceof SQLException sqlEx && "23514".equals(sqlEx.getSQLState()));
    }

    @Test
    void sequenceBranchesDiSetelDiAtasIdSeedAwal() {
        Branch saved = branchRepository.saveAndFlush(
                new Branch("SBY-01", "Cabang Surabaya Tunjungan", "Surabaya", "Asia/Jakarta", Instant.now()));

        assertTrue(saved.getId() > 2L);
    }
}
