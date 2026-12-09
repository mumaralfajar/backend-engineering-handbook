// File: solusi/latihan-4/src/test/java/com/example/belajar/latihan4/Latihan4ApiTest.java
package com.example.belajar.latihan4;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.content;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.sql.Connection;
import java.sql.DriverManager;
import java.sql.SQLException;
import java.sql.Statement;
import java.util.List;
import java.util.UUID;
import org.junit.jupiter.api.AfterAll;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.MediaType;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.test.web.servlet.MockMvc;

@SpringBootTest
@AutoConfigureMockMvc
class Latihan4ApiTest {

    private static final String SCHEMA = "m23_l4b_" + UUID.randomUUID().toString().replace("-", "").substring(0, 8);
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
    private MockMvc mockMvc;

    @Autowired
    private SavingsGoalRepository repository;

    @Test
    void postGoalBaruDanDuplikatMengembalikan201Dan409() throws Exception {
        String payload = """
                {
                  "accountNumber": "9060000011",
                  "targetAmount": 12000000.00,
                  "dailyAutoDebit": 200000.00
                }
                """;

        mockMvc.perform(post("/api/v1/goals")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(payload))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.accountNumber").value("9060000011"));

        mockMvc.perform(post("/api/v1/goals")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(payload))
                .andExpect(status().isConflict())
                .andExpect(content().contentTypeCompatibleWith(MediaType.APPLICATION_PROBLEM_JSON))
                .andExpect(jsonPath("$.detail").value("Nomor rekening sudah memiliki goal."));
    }

    @Test
    void patchAutoDebitDanGetMissingMengembalikan200Dan404() throws Exception {
        mockMvc.perform(post("/api/v1/goals")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {
                                  "accountNumber": "9060000022",
                                  "targetAmount": 15000000.00,
                                  "dailyAutoDebit": 150000.00
                                }
                                """))
                .andExpect(status().isCreated());

        mockMvc.perform(patch("/api/v1/goals/9060000022/auto-debit")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                { "dailyAutoDebit": 450000.00 }
                                """))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.dailyAutoDebit").value(450000.00));

        // Baca ulang di request terpisah: respons PATCH saja tidak membuktikan nilainya tersimpan.
        mockMvc.perform(get("/api/v1/goals/9060000022"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.dailyAutoDebit").value(450000.00));

        mockMvc.perform(get("/api/v1/goals/9999999999"))
                .andExpect(status().isNotFound())
                .andExpect(content().contentTypeCompatibleWith(MediaType.APPLICATION_PROBLEM_JSON));
    }

    @Test
    void inputTidakValidMengembalikan400ProblemDetailTanpaMenyimpan() throws Exception {
        long sebelum = repository.count();

        for (String[] kasus : List.of(
                new String[] {"\"9060 000033\"", "1000.00"},
                new String[] {"\"      \"", "1000.00"},
                new String[] {"\"906000003300000000000\"", "1000.00"},
                new String[] {"null", "1000.00"},
                new String[] {"\"9060000033\"", "100000000000000000000"},
                new String[] {"\"9060000033\"", "0.005"},
                new String[] {"\"9060000033\"", "1e2147483647"},
                new String[] {"\"9060000033\"", "-1"})) {
            mockMvc.perform(post("/api/v1/goals")
                            .contentType(MediaType.APPLICATION_JSON)
                            .content("""
                                    { "accountNumber": %s, "targetAmount": %s, "dailyAutoDebit": 1000.00 }
                                    """.formatted(kasus[0], kasus[1])))
                    .andExpect(status().isBadRequest())
                    .andExpect(content().contentTypeCompatibleWith(MediaType.APPLICATION_PROBLEM_JSON));
        }
        mockMvc.perform(post("/api/v1/goals")
                        .contentType(MediaType.APPLICATION_JSON)
                        .accept(MediaType.APPLICATION_XML)
                        .content("""
                                { "accountNumber": "9060000033", "targetAmount": 1000.00, "dailyAutoDebit": 1000.00 }
                                """))
                .andExpect(status().isNotAcceptable());
        mockMvc.perform(post("/api/v1/goals")
                        .contentType(MediaType.APPLICATION_JSON)
                        .accept(MediaType.parseMediaType("application/json;charset=ISO-8859-1"))
                        .content("""
                                { "accountNumber": "9060000033", "targetAmount": 1000.00, "dailyAutoDebit": 1000.00 }
                                """))
                .andExpect(status().isNotAcceptable());

        assertEquals(sebelum, repository.count());

        mockMvc.perform(post("/api/v1/goals")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                { "accountNumber": "9060000044", "targetAmount": 1000.00, "dailyAutoDebit": 1000.00 }
                                """))
                .andExpect(status().isCreated());
        for (String nominal : List.of("-1", "0.005", "100000000000000000000", "null")) {
            mockMvc.perform(patch("/api/v1/goals/9060000044/auto-debit")
                            .contentType(MediaType.APPLICATION_JSON)
                            .content("{ \"dailyAutoDebit\": " + nominal + " }"))
                    .andExpect(status().isBadRequest())
                    .andExpect(content().contentTypeCompatibleWith(MediaType.APPLICATION_PROBLEM_JSON));
        }
        mockMvc.perform(get("/api/v1/goals/9060000044"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.dailyAutoDebit").value(1000.00));
    }

    private static String env(String name, String fallback) {
        String v = System.getenv(name);
        return (v == null || v.isBlank()) ? fallback : v;
    }
}
