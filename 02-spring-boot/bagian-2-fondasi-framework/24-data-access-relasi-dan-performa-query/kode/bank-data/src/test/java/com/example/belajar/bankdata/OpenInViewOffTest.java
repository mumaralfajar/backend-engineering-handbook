// File: kode/bank-data/src/test/java/com/example/belajar/bankdata/OpenInViewOffTest.java
package com.example.belajar.bankdata;

import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;

import jakarta.servlet.ServletException;
import java.sql.SQLException;
import org.hibernate.LazyInitializationException;
import org.junit.jupiter.api.AfterAll;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.context.annotation.Import;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.test.web.servlet.MockMvc;

// Memakai application.yml apa adanya: open-in-view false.
@SpringBootTest
@AutoConfigureMockMvc
@Import(LazyProbeController.class)
class OpenInViewOffTest {

    private static final String SCHEMA = PostgresSchemaSupport.newSchemaName();

    @DynamicPropertySource
    static void configureProperties(DynamicPropertyRegistry registry) {
        PostgresSchemaSupport.register(registry, SCHEMA);
    }

    @AfterAll
    static void cleanupSchema() throws SQLException {
        PostgresSchemaSupport.dropSchema(SCHEMA);
    }

    @Autowired private MockMvc mockMvc;

    @Test
    void relasiLazyDiControllerGagal() {
        ServletException error = assertThrows(ServletException.class,
                () -> mockMvc.perform(get("/probe/9010000017")));

        assertTrue(error.getCause() instanceof LazyInitializationException, String.valueOf(error.getCause()));
    }
}
