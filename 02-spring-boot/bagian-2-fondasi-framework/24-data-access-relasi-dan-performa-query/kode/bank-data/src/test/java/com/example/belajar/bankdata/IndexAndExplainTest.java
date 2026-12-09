// File: kode/bank-data/src/test/java/com/example/belajar/bankdata/IndexAndExplainTest.java
package com.example.belajar.bankdata;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.sql.Connection;
import java.sql.DriverManager;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.sql.Statement;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import org.flywaydb.core.Flyway;
import org.junit.jupiter.api.AfterAll;
import org.junit.jupiter.api.Test;

// Tanpa Spring context: migration dijalankan bertahap supaya plan sebelum dan sesudah V4 bisa dibandingkan.
// Skrip SQL-nya sama dengan yang Anda jalankan lewat psql.
class IndexAndExplainTest {

    private static final String SCHEMA = PostgresSchemaSupport.newSchemaName();
    private static final Path SCRIPTS = Path.of("..", "operasional");

    @AfterAll
    static void cleanupSchema() throws SQLException {
        PostgresSchemaSupport.dropSchema(SCHEMA);
    }

    @Test
    void indexV4MengubahSeqScanMenjadiIndexScan() throws Exception {
        migrate("3");
        execute(script("load-explain-data.sql"));
        // Menjalankan ulang tidak boleh gagal atau menggandakan data.
        execute(script("load-explain-data.sql"));
        assertEquals(List.of("200000"), column("SELECT CAST(COUNT(*) AS text) FROM account_entries"));

        assertEquals(List.of("account_entries.account_id"), foreignKeysWithoutIndex());
        String before = explain();
        System.out.println("=== SEBELUM V4\n" + before);
        assertTrue(before.contains("Seq Scan on account_entries"), before);
        assertTrue(before.contains("Sort Key: account_entries.posted_at DESC")
                || before.contains("Sort Key: posted_at DESC"), before);

        migrate("4");
        execute("ANALYZE account_entries");

        assertEquals(List.of(), foreignKeysWithoutIndex());
        String after = explain();
        System.out.println("=== SESUDAH V4\n" + after);
        assertTrue(after.contains("Index Scan using idx_account_entries_account_posted"), after);
        assertTrue(after.contains("Index Searches: 1"), after);
        assertFalse(after.contains("Sort"), after);
        assertFalse(after.contains("Seq Scan"), after);
    }

    private static void migrate(String target) {
        Flyway.configure()
                .dataSource(url(), env("DB_USERNAME", "postgres"), env("DB_PASSWORD", "postgres"))
                .schemas(SCHEMA)
                .locations("classpath:db/migration")
                .configuration(Map.of("flyway.postgresql.transactional.lock", "false"))
                .target(target)
                .load()
                .migrate();
    }

    private static String explain() throws SQLException, IOException {
        return String.join("\n", column(script("explain-mutasi.sql")));
    }

    private static List<String> foreignKeysWithoutIndex() throws SQLException, IOException {
        List<String> found = new ArrayList<>();
        try (Connection connection = connect(); Statement statement = connection.createStatement();
                ResultSet rows = statement.executeQuery(script("fk-tanpa-index.sql"))) {
            while (rows.next()) {
                found.add(rows.getString("table_name") + "." + rows.getString("column_name"));
            }
        }
        return found;
    }

    private static List<String> column(String sql) throws SQLException {
        List<String> values = new ArrayList<>();
        try (Connection connection = connect(); Statement statement = connection.createStatement();
                ResultSet rows = statement.executeQuery(sql)) {
            while (rows.next()) {
                values.add(rows.getString(1));
            }
        }
        return values;
    }

    private static void execute(String sql) throws SQLException {
        try (Connection connection = connect(); Statement statement = connection.createStatement()) {
            statement.execute(sql);
        }
    }

    private static String script(String name) throws IOException {
        return Files.readString(SCRIPTS.resolve(name));
    }

    private static Connection connect() throws SQLException {
        return DriverManager.getConnection(url(), env("DB_USERNAME", "postgres"), env("DB_PASSWORD", "postgres"));
    }

    private static String url() {
        String base = env("DB_URL", "jdbc:postgresql://localhost:5432/belajar");
        return base + (base.contains("?") ? "&" : "?") + "currentSchema=" + SCHEMA;
    }

    private static String env(String name, String fallback) {
        String value = System.getenv(name);
        return value == null || value.isBlank() ? fallback : value;
    }
}
