// File: kode/bank-data/src/test/java/com/example/belajar/bankdata/SeedScriptTest.java
package com.example.belajar.bankdata;

import static org.junit.jupiter.api.Assertions.assertEquals;

import java.sql.SQLException;
import java.util.List;
import javax.sql.DataSource;
import org.junit.jupiter.api.AfterAll;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.core.io.ClassPathResource;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.jdbc.datasource.init.ResourceDatabasePopulator;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;

@SpringBootTest
class SeedScriptTest {

    private static final String SCHEMA = PostgresSchemaSupport.newSchemaName();

    @DynamicPropertySource
    static void configureProperties(DynamicPropertyRegistry registry) {
        PostgresSchemaSupport.register(registry, SCHEMA);
    }

    @AfterAll
    static void cleanupSchema() throws SQLException {
        PostgresSchemaSupport.dropSchema(SCHEMA);
    }

    @Autowired private DataSource dataSource;
    @Autowired private JdbcClient jdbc;

    @Test
    void seedAmanDijalankanUlang() {
        List<Long> before = rowCounts();

        new ResourceDatabasePopulator(new ClassPathResource("db/seed/R__seed_dev_reference.sql"))
                .execute(dataSource);

        assertEquals(List.of(2L, 2L, 2L, 3L, 3L, 3L, 4L), before);
        assertEquals(before, rowCounts());
    }

    @Test
    void mutasiSeedSesuaiDenganSaldoRekening() {
        long mismatched = jdbc.sql("""
                SELECT COUNT(*) FROM accounts a
                WHERE a.balance <> (
                    SELECT COALESCE(SUM(CASE WHEN e.direction = 'CREDIT' THEN e.amount ELSE -e.amount END), 0)
                    FROM account_entries e WHERE e.account_id = a.id)
                """)
                .query(Long.class)
                .single();

        assertEquals(0, mismatched);
    }

    private List<Long> rowCounts() {
        return List.of("branches", "customers", "accounts", "digital_services", "account_services",
                        "customer_contacts", "account_entries")
                .stream()
                .map(table -> jdbc.sql("SELECT COUNT(*) FROM " + table).query(Long.class).single())
                .toList();
    }
}
