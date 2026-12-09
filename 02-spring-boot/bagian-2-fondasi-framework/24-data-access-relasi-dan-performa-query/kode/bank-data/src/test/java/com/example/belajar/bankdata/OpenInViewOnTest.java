// File: kode/bank-data/src/test/java/com/example/belajar/bankdata/OpenInViewOnTest.java
package com.example.belajar.bankdata;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.content;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.sql.SQLException;
import org.junit.jupiter.api.AfterAll;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.context.annotation.Import;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.test.web.servlet.MockMvc;

@SpringBootTest(properties = "spring.jpa.open-in-view=true")
@AutoConfigureMockMvc
@Import({LazyProbeController.class, SqlRecorder.class})
class OpenInViewOnTest {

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
    @Autowired private SqlRecorder sql;

    @Test
    void openInViewMenyembunyikanQueryTambahanDiController() throws Exception {
        sql.clear();

        mockMvc.perform(get("/probe/9010000017"))
                .andExpect(status().isOk())
                .andExpect(content().string("Budi Santoso"));

        assertEquals(2, sql.count(), sql.statements()::toString);
    }
}
