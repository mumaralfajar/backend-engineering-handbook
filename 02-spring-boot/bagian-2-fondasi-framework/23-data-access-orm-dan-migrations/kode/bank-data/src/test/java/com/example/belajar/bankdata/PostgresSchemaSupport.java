// File: kode/bank-data/src/test/java/com/example/belajar/bankdata/PostgresSchemaSupport.java
package com.example.belajar.bankdata;

import java.sql.Connection;
import java.sql.DriverManager;
import java.sql.SQLException;
import java.sql.Statement;
import java.util.UUID;
import org.springframework.test.context.DynamicPropertyRegistry;

final class PostgresSchemaSupport {

    private static final String DEFAULT_BASE_URL = "jdbc:postgresql://localhost:5432/belajar";
    private static final String DEFAULT_USERNAME = "postgres";
    private static final String DEFAULT_PASSWORD = "postgres";

    private PostgresSchemaSupport() {
    }

    static String newSchemaName() {
        return "m23_" + UUID.randomUUID().toString().replace("-", "").substring(0, 10);
    }

    static void register(DynamicPropertyRegistry registry, String schemaName) {
        registerDatasource(registry, schemaName);
        registry.add("spring.flyway.locations", () -> "classpath:db/migration,classpath:db/seed");
    }

    // Hanya koneksi dan schema; lokasi Flyway mengikuti application.yml.
    static void registerDatasource(DynamicPropertyRegistry registry, String schemaName) {
        String baseUrl = envOrDefault("DB_URL", DEFAULT_BASE_URL);
        String username = envOrDefault("DB_USERNAME", DEFAULT_USERNAME);
        String password = envOrDefault("DB_PASSWORD", DEFAULT_PASSWORD);
        String separator = baseUrl.contains("?") ? "&" : "?";
        String schemaUrl = baseUrl + separator + "currentSchema=" + schemaName;

        registry.add("spring.datasource.url", () -> schemaUrl);
        registry.add("spring.datasource.username", () -> username);
        registry.add("spring.datasource.password", () -> password);
        registry.add("spring.flyway.schemas", () -> schemaName);
        registry.add("spring.flyway.create-schemas", () -> "true");
        registry.add("spring.jpa.properties.hibernate.default_schema", () -> schemaName);
    }

    static void dropSchema(String schemaName) throws SQLException {
        String baseUrl = envOrDefault("DB_URL", DEFAULT_BASE_URL);
        String username = envOrDefault("DB_USERNAME", DEFAULT_USERNAME);
        String password = envOrDefault("DB_PASSWORD", DEFAULT_PASSWORD);

        try (Connection conn = DriverManager.getConnection(baseUrl, username, password);
             Statement stmt = conn.createStatement()) {
            stmt.execute("DROP SCHEMA IF EXISTS \"" + schemaName + "\" CASCADE");
        }
    }

    private static String envOrDefault(String name, String fallback) {
        String value = System.getenv(name);
        return (value == null || value.isBlank()) ? fallback : value;
    }
}
