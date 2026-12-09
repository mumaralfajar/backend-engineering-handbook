// File: solusi/latihan-4/src/test/java/com/example/belajar/latihan4/Latihan4PersistenceStateTest.java
package com.example.belajar.latihan4;

import static org.junit.jupiter.api.Assertions.assertEquals;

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
import org.springframework.boot.data.jpa.test.autoconfigure.DataJpaTest;
import org.springframework.boot.jdbc.test.autoconfigure.AutoConfigureTestDatabase;
import org.springframework.boot.jdbc.test.autoconfigure.AutoConfigureTestDatabase.Replace;
import org.springframework.boot.jpa.test.autoconfigure.TestEntityManager;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;

@DataJpaTest
@AutoConfigureTestDatabase(replace = Replace.NONE)
class Latihan4PersistenceStateTest {

    private static final String SCHEMA = "m23_l4a_" + UUID.randomUUID().toString().replace("-", "").substring(0, 8);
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
    private TestEntityManager entityManager;

    @Autowired
    private SavingsGoalRepository repository;

    @Test
    void dirtyCheckingMenyimpanPerubahanTanpaMemanggilSave() {
        SavingsGoal goal = entityManager.persistAndFlush(new SavingsGoal(
                "9050000001", new BigDecimal("20000000.00"), new BigDecimal("250000.00"), Instant.parse("2026-06-15T01:00:00Z")));

        goal.updateDailyAutoDebit(new BigDecimal("500000.00"), Instant.parse("2026-06-15T02:00:00Z"));
        entityManager.flush();
        entityManager.clear();

        SavingsGoal reloaded = repository.findByAccountNumber("9050000001").orElseThrow();
        assertEquals(0, new BigDecimal("500000.00").compareTo(reloaded.getDailyAutoDebit()));
    }

    @Test
    void detachMelepaskanEntityDariPersistenceContextSampaiMerge() {
        SavingsGoal goal = entityManager.persistAndFlush(new SavingsGoal(
                "9050000002", new BigDecimal("10000000.00"), new BigDecimal("100000.00"), Instant.parse("2026-06-15T01:00:00Z")));

        entityManager.detach(goal);
        goal.updateDailyAutoDebit(new BigDecimal("300000.00"), Instant.parse("2026-06-15T03:00:00Z"));
        entityManager.flush();
        entityManager.clear();

        // Perubahan sebelum merge tidak terkirim ke database.
        SavingsGoal unchanged = repository.findByAccountNumber("9050000002").orElseThrow();
        assertEquals(0, new BigDecimal("100000.00").compareTo(unchanged.getDailyAutoDebit()));

        entityManager.merge(goal);
        entityManager.flush();
        entityManager.clear();

        SavingsGoal merged = repository.findByAccountNumber("9050000002").orElseThrow();
        assertEquals(0, new BigDecimal("300000.00").compareTo(merged.getDailyAutoDebit()));
    }

    private static String env(String name, String fallback) {
        String v = System.getenv(name);
        return (v == null || v.isBlank()) ? fallback : v;
    }
}
