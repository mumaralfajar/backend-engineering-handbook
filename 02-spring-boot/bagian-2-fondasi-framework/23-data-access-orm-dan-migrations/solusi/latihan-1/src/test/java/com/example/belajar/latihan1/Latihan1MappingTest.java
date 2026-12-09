// File: solusi/latihan-1/src/test/java/com/example/belajar/latihan1/Latihan1MappingTest.java
package com.example.belajar.latihan1;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.math.BigDecimal;
import java.sql.Connection;
import java.sql.DriverManager;
import java.sql.SQLException;
import java.sql.Statement;
import java.time.Instant;
import java.util.UUID;
import org.junit.jupiter.api.AfterAll;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;

@SpringBootTest
class Latihan1MappingTest {

    private static final String SCHEMA = "m23_l1_" + UUID.randomUUID().toString().replace("-", "").substring(0, 8);
    private static final String BASE_URL = env("DB_URL", "jdbc:postgresql://localhost:5432/belajar");
    private static final String USER = env("DB_USERNAME", "postgres");
    private static final String PASS = env("DB_PASSWORD", "postgres");

    @DynamicPropertySource
    static void registerProps(DynamicPropertyRegistry registry) {
        String sep = BASE_URL.contains("?") ? "&" : "?";
        registry.add("spring.datasource.url", () -> BASE_URL + sep + "currentSchema=" + SCHEMA);
        registry.add("spring.datasource.username", () -> USER);
        registry.add("spring.datasource.password", () -> PASS);
        registry.add("spring.flyway.schemas", () -> SCHEMA);
        registry.add("spring.flyway.create-schemas", () -> "true");
        registry.add("spring.jpa.properties.hibernate.default_schema", () -> SCHEMA);
    }

    @AfterAll
    static void cleanup() throws SQLException {
        try (Connection c = DriverManager.getConnection(BASE_URL, USER, PASS);
             Statement s = c.createStatement()) {
            s.execute("DROP SCHEMA IF EXISTS \"" + SCHEMA + "\" CASCADE");
        }
    }

    @Autowired
    private BankProductRepository productRepository;

    @Autowired
    private BeneficiaryRepository beneficiaryRepository;

    @Autowired
    private JdbcTemplate jdbcTemplate;

    @Test
    void bankProductMenggunakanSequenceGenerator() {
        BankProduct saved = productRepository.saveAndFlush(
                new BankProduct("TAB-KENARI", "Tabungan Kenari Utama", new BigDecimal("50000.50"), Instant.now()));

        assertNotNull(saved.getId());
        assertTrue(saved.getId() > 0L);
        assertEquals(0, new BigDecimal("50000.50").compareTo(saved.getMinOpeningDeposit()));
    }

    @Test
    void beneficiaryMenghasilkanUuidV7() {
        Beneficiary saved = beneficiaryRepository.saveAndFlush(
                new Beneficiary("8811000011", "014", "Ratna Sari", "Supplier Kain", Instant.now()));

        assertNotNull(saved.getId());
        assertEquals(7, saved.getId().version());
    }

    @Test
    void minOpeningDepositNegatifDitolakCheckConstraint() {
        DataIntegrityViolationException ex = assertThrows(DataIntegrityViolationException.class, () ->
                productRepository.saveAndFlush(
                        new BankProduct("TAB-NEG", "Produk Negatif", new BigDecimal("-1.00"), Instant.now())));

        assertTrue(ex.getMostSpecificCause() instanceof SQLException sqlEx && "23514".equals(sqlEx.getSQLState()));
    }

    @Test
    void kombinasiBankCodeDanAccountNumberUnikDitolakDatabase() {
        beneficiaryRepository.saveAndFlush(
                new Beneficiary("7700112233", "008", "Budi Santoso", null, Instant.now()));

        // Nomor rekening sama di bank berbeda tetap diperbolehkan oleh composite unique.
        Beneficiary differentBank = beneficiaryRepository.saveAndFlush(
                new Beneficiary("7700112233", "009", "Budi Santoso", null, Instant.now()));
        assertNotNull(differentBank.getId());

        DataIntegrityViolationException dupEx = assertThrows(DataIntegrityViolationException.class, () ->
                beneficiaryRepository.saveAndFlush(
                        new Beneficiary("7700112233", "008", "Budi Duplikat", null, Instant.now())));
        assertTrue(dupEx.getMostSpecificCause() instanceof SQLException sqlEx && "23505".equals(sqlEx.getSQLState()));
        assertEquals(2, jdbcTemplate.queryForObject("SELECT COUNT(*) FROM beneficiaries WHERE account_number = '7700112233'", Integer.class));
    }

    private static String env(String name, String fallback) {
        String v = System.getenv(name);
        return (v == null || v.isBlank()) ? fallback : v;
    }
}
