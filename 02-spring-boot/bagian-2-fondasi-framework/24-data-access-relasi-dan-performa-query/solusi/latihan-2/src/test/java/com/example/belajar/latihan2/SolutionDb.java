// File: solusi/latihan-2/src/test/java/com/example/belajar/latihan2/SolutionDb.java
package com.example.belajar.latihan2;

import java.sql.Connection;
import java.sql.DriverManager;
import java.sql.SQLException;
import java.sql.Statement;
import java.util.UUID;
import org.springframework.test.context.DynamicPropertyRegistry;

// Setiap test class memakai schema sementara sendiri di database belajar dan menghapusnya di akhir.
final class SolutionDb {

    private static final String BASE_URL = env("DB_URL", "jdbc:postgresql://localhost:5432/belajar");
    private static final String USER = env("DB_USERNAME", "postgres");
    private static final String PASS = env("DB_PASSWORD", "postgres");

    private SolutionDb() {
    }

    static String newSchema() {
        return "m24_l2_" + UUID.randomUUID().toString().replace("-", "").substring(0, 8);
    }

    static String url(String schema) {
        return BASE_URL + (BASE_URL.contains("?") ? "&" : "?") + "currentSchema=" + schema;
    }

    static String user() {
        return USER;
    }

    static String password() {
        return PASS;
    }

    static void register(DynamicPropertyRegistry registry, String schema) {
        registry.add("spring.datasource.url", () -> url(schema));
        registry.add("spring.datasource.username", () -> USER);
        registry.add("spring.datasource.password", () -> PASS);
        registry.add("spring.flyway.schemas", () -> schema);
        registry.add("spring.flyway.create-schemas", () -> "true");
        registry.add("spring.jpa.properties.hibernate.default_schema", () -> schema);
    }

    static void drop(String schema) throws SQLException {
        try (Connection connection = DriverManager.getConnection(BASE_URL, USER, PASS);
                Statement statement = connection.createStatement()) {
            statement.execute("DROP SCHEMA IF EXISTS \"" + schema + "\" CASCADE");
        }
    }

    private static String env(String name, String fallback) {
        String value = System.getenv(name);
        return value == null || value.isBlank() ? fallback : value;
    }
}
