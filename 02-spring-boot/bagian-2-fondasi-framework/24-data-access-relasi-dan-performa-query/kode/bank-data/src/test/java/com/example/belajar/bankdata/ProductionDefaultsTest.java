// File: kode/bank-data/src/test/java/com/example/belajar/bankdata/ProductionDefaultsTest.java
package com.example.belajar.bankdata;

import static org.junit.jupiter.api.Assertions.assertEquals;

import java.sql.SQLException;
import java.util.List;
import org.junit.jupiter.api.AfterAll;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.core.env.Environment;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;

// Test lain menambahkan db/seed. Yang ini menguji konfigurasi default seperti yang dipakai production.
@SpringBootTest
class ProductionDefaultsTest {

    private static final String SCHEMA = PostgresSchemaSupport.newSchemaName();

    @DynamicPropertySource
    static void configureProperties(DynamicPropertyRegistry registry) {
        PostgresSchemaSupport.registerDatasource(registry, SCHEMA);
    }

    @AfterAll
    static void cleanupSchema() throws SQLException {
        PostgresSchemaSupport.dropSchema(SCHEMA);
    }

    @Autowired
    private Environment environment;

    @Autowired
    private JdbcTemplate jdbcTemplate;

    @Test
    void konfigurasiDefaultTidakMemuatSeedDanTidakMengubahSchema() {
        List<String> versions = jdbcTemplate.queryForList(
                "SELECT COALESCE(version, 'R') FROM flyway_schema_history WHERE type = 'SQL' ORDER BY installed_rank",
                String.class);

        assertEquals(List.of("1", "2", "3", "4"), versions);
        assertEquals(0, jdbcTemplate.queryForObject("SELECT COUNT(*) FROM customers", Integer.class));
        assertEquals("validate", environment.getProperty("spring.jpa.hibernate.ddl-auto"));
        assertEquals("false", environment.getProperty("spring.jpa.open-in-view"));
        assertEquals("true", environment.getProperty(
                "spring.jpa.properties.hibernate.query.fail_on_pagination_over_collection_fetch"));
        assertEquals("false", environment.getProperty("spring.flyway.postgresql.transactional-lock"));
    }
}
