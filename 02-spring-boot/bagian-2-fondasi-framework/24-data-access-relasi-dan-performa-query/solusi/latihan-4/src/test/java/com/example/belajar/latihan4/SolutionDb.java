// File: solusi/latihan-4/src/test/java/com/example/belajar/latihan4/SolutionDb.java
package com.example.belajar.latihan4;

import java.sql.Connection;
import java.sql.DriverManager;
import java.sql.SQLException;
import java.sql.Statement;
import java.util.UUID;

// Test ini memakai schema sementara di database belajar dan menghapusnya di akhir.
final class SolutionDb {

    private static final String BASE_URL = env("DB_URL", "jdbc:postgresql://localhost:5432/belajar");
    private static final String USER = env("DB_USERNAME", "postgres");
    private static final String PASS = env("DB_PASSWORD", "postgres");

    private SolutionDb() {
    }

    static String newSchema() {
        return "m24_l4_" + UUID.randomUUID().toString().replace("-", "").substring(0, 8);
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

    static Connection connect(String schema) throws SQLException {
        return DriverManager.getConnection(url(schema), USER, PASS);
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
