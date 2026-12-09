// File: solusi/latihan-2/src/test/java/com/example/belajar/latihan2/Latihan2RepositoryTest.java
package com.example.belajar.latihan2;

import static org.junit.jupiter.api.Assertions.assertEquals;

import java.math.BigDecimal;
import java.sql.Connection;
import java.sql.DriverManager;
import java.sql.SQLException;
import java.sql.Statement;
import java.time.Instant;
import java.util.List;
import java.util.UUID;
import org.junit.jupiter.api.AfterAll;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.transaction.support.TransactionTemplate;

@SpringBootTest
class Latihan2RepositoryTest {

    private static final String SCHEMA = "m23_l2_" + UUID.randomUUID().toString().replace("-", "").substring(0, 8);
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
    private CustomerAccountRepository repository;

    @Autowired
    private TransactionTemplate txTemplate;

    @BeforeEach
    void resetRows() {
        repository.deleteAllInBatch();
        Instant now = Instant.parse("2026-06-10T01:00:00Z");
        repository.saveAllAndFlush(List.of(
                new CustomerAccount("9100000001", "CIF-L2-01", "RETAIL", new BigDecimal("2500000.00"), "ACTIVE", now),
                new CustomerAccount("9100000002", "CIF-L2-01", "RETAIL", new BigDecimal("7500000.00"), "ACTIVE", now),
                // Milik CIF lain tetapi aktif, dan milik CIF yang diuji tetapi beku: keduanya harus tersaring.
                new CustomerAccount("9100000003", "CIF-L2-02", "CORPORATE", new BigDecimal("40000000.00"), "ACTIVE", now),
                new CustomerAccount("9100000004", "CIF-L2-01", "RETAIL", new BigDecimal("1000000.00"), "FROZEN", now)));
    }

    @Test
    void derivedQueryMengurutkanRekeningAktifMilikNasabah() {
        List<CustomerAccount> list = repository.findByCustomerCifAndStatusOrderByAccountNumberAsc("CIF-L2-01", "ACTIVE");

        assertEquals(List.of("9100000001", "9100000002"), list.stream().map(CustomerAccount::getAccountNumber).toList());
    }

    @Test
    void jpqlConstructorProjectionMemuatDtoTanpaEntitasPenuh() {
        List<CustomerAccountSummary> views = repository.findSummariesBySegment("RETAIL");

        // Projection per segmen tidak menyaring status, jadi rekening beku ikut tampil.
        assertEquals(List.of("9100000001", "9100000002", "9100000004"),
                views.stream().map(CustomerAccountSummary::accountNumber).toList());
        assertEquals(0, new BigDecimal("2500000.00").compareTo(views.getFirst().balance()));
    }

    @Test
    void jpqlSumMenghitungTotalSaldoAktifCif() {
        BigDecimal total = repository.sumActiveBalanceByCif("CIF-L2-01");

        assertEquals(0, new BigDecimal("10000000.00").compareTo(total));
    }

    @Test
    void modifyingClearAutomaticallyMemperbaruiFirstLevelCache() {
        String latestStatus = txTemplate.execute(tx -> {
            CustomerAccount loaded = repository.findByAccountNumber("9100000001").orElseThrow();
            assertEquals("ACTIVE", loaded.getStatus());

            int affected = repository.freezeActiveByCif("CIF-L2-01", "FROZEN", Instant.parse("2026-06-10T02:00:00Z"));
            assertEquals(2, affected);

            return repository.findByAccountNumber("9100000001").orElseThrow().getStatus();
        });

        assertEquals("FROZEN", latestStatus);
    }

    private static String env(String name, String fallback) {
        String v = System.getenv(name);
        return (v == null || v.isBlank()) ? fallback : v;
    }
}
