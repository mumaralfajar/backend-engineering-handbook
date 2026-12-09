// File: solusi/latihan-3/src/test/java/com/example/belajar/latihan3/Latihan3MigrationTest.java
package com.example.belajar.latihan3;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.math.BigDecimal;
import java.sql.Connection;
import java.sql.DriverManager;
import java.sql.SQLException;
import java.sql.Statement;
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
class Latihan3MigrationTest {

    private static final String SCHEMA = "m23_l3_" + UUID.randomUUID().toString().replace("-", "").substring(0, 8);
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
    private Flyway flyway;

    @Autowired
    private JdbcTemplate jdbcTemplate;

    @Autowired
    private DataSource dataSource;

    @Autowired
    private AtmCardRepository cardRepository;

    @Test
    void flywayHistoryMencatatV1V2DanRepeatableSeed() {
        List<String> versions = jdbcTemplate.queryForList(
                "SELECT COALESCE(version, 'R') FROM flyway_schema_history WHERE success = true AND type = 'SQL' ORDER BY installed_rank",
                String.class);

        assertEquals(List.of("1", "2", "R"), versions);
        AtmCard seeded = cardRepository.findByCardNumber("5211000000000002").orElseThrow();
        assertEquals(0, new BigDecimal("15000000.00").compareTo(seeded.getDailyAtmLimit()));
    }

    @Test
    void skripSeedAmanDijalankanUlangTanpaMenggandakanAtauMenimpa() {
        jdbcTemplate.update("UPDATE atm_cards SET daily_atm_limit = 1.00 WHERE card_number = '5211000000000001'");

        try {
            // flyway.migrate() melewati R__ yang checksum-nya sama, jadi skripnya dieksekusi langsung.
            assertEquals(0, flyway.migrate().migrationsExecuted);
            new ResourceDatabasePopulator(new ClassPathResource("db/seed/R__seed_atm_cards.sql"))
                    .execute(dataSource);

            assertEquals(2L, cardRepository.count());
            assertEquals(new BigDecimal("1.00"),
                    cardRepository.findByCardNumber("5211000000000001").orElseThrow().getDailyAtmLimit());
        } finally {
            jdbcTemplate.update(
                    "UPDATE atm_cards SET daily_atm_limit = 10000000.00 WHERE card_number = '5211000000000001'");
        }
    }

    @Test
    void checkConstraintMenolakDailyAtmLimitNegatif() {
        DataIntegrityViolationException ex = assertThrows(DataIntegrityViolationException.class, () ->
                jdbcTemplate.update(
                        """
                        INSERT INTO atm_cards (id, card_number, account_number, status, daily_atm_limit, issued_at)
                        VALUES (?, '5211999999999999', '9090000001', 'ACTIVE', -50000.00, NOW())
                        """,
                        UUID.randomUUID()));

        assertTrue(ex.getMostSpecificCause() instanceof SQLException sqlEx && "23514".equals(sqlEx.getSQLState()));
    }

    private static String env(String name, String fallback) {
        String v = System.getenv(name);
        return (v == null || v.isBlank()) ? fallback : v;
    }
}
