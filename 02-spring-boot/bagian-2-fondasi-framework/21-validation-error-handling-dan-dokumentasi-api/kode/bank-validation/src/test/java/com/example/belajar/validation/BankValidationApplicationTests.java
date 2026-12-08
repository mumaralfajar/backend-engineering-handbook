// File: bank-validation/src/test/java/com/example/belajar/validation/BankValidationApplicationTests.java
package com.example.belajar.validation;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.content;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.time.Clock;
import java.time.Instant;
import java.time.ZoneOffset;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.context.TestConfiguration;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Primary;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MockMvc;

@SpringBootTest
@AutoConfigureMockMvc
class BankValidationApplicationTests {

    @TestConfiguration
    static class FixedClockConfig {
        @Bean
        @Primary
        Clock fixedTestClock() {
            return Clock.fixed(Instant.parse("2026-04-20T09:15:00Z"), ZoneOffset.UTC);
        }
    }

    @Autowired
    private MockMvc mockMvc;

    @Test
    void menolakBeanValidationDanCustomConstraintSebagaiProblemDetail400() throws Exception {
        String invalidJson = """
                {
                  "referenceId": "BAD-REF",
                  "sourceAccount": "XX-999",
                  "targetAccount": "XX-999",
                  "amountIdr": 500.00,
                  "note": "Uji error"
                }
                """;

        mockMvc.perform(post("/api/v1/transfers")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(invalidJson))
                .andExpect(status().isBadRequest())
                .andExpect(content().contentTypeCompatibleWith(MediaType.APPLICATION_PROBLEM_JSON))
                .andExpect(jsonPath("$.status").value(400))
                .andExpect(jsonPath("$.errors.referenceId").isArray())
                .andExpect(jsonPath("$.errors.sourceAccount").isArray())
                .andExpect(jsonPath("$.errors.amountIdr").isArray())
                .andExpect(jsonPath("$.timestamp").value("2026-04-20T09:15:00Z"));
    }

    @Test
    void menolakRekeningAsalDanTujuanKembarDenganDifferentAccounts() throws Exception {
        String sameAccountsJson = """
                {
                  "referenceId": "TRX-2026-011",
                  "sourceAccount": "KN-01000001",
                  "targetAccount": "KN-01000001",
                  "amountIdr": 10000.00
                }
                """;

        mockMvc.perform(post("/api/v1/transfers")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(sameAccountsJson))
                .andExpect(status().isBadRequest())
                .andExpect(content().contentTypeCompatibleWith(MediaType.APPLICATION_PROBLEM_JSON))
                .andExpect(jsonPath("$.errors.targetAccount[0]")
                        .value("Rekening asal dan rekening tujuan transfer tidak boleh sama."));
    }

    @Test
    void menolakParameterPathInvalidDengan400ProblemDetail() throws Exception {
        mockMvc.perform(get("/api/v1/accounts/INVALID-ACC"))
                .andExpect(status().isBadRequest())
                .andExpect(content().contentTypeCompatibleWith(MediaType.APPLICATION_PROBLEM_JSON))
                .andExpect(jsonPath("$.status").value(400))
                .andExpect(jsonPath("$.errors").exists());
    }

    @Test
    void memprosesTransferValidLaluMemetakan404_409_422_Dan500Tersanitasi() throws Exception {
        String validJson = """
                {
                  "referenceId": "TRX-2026-101",
                  "sourceAccount": "KN-01000001",
                  "targetAccount": "KN-02000002",
                  "amountIdr": 250000.00,
                  "note": "Setoran cabang"
                }
                """;

        mockMvc.perform(post("/api/v1/transfers")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(validJson))
                .andExpect(status().isCreated())
                .andExpect(header().string("Location", "/api/v1/transfers/TRX-2026-101"))
                .andExpect(jsonPath("$.processedAtUtc").value("2026-04-20T09:15:00Z"))
                .andExpect(jsonPath("$.remainingBalanceIdr").value(24750000.00));

        // 409 Duplikat referenceId
        mockMvc.perform(post("/api/v1/transfers")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(validJson))
                .andExpect(status().isConflict())
                .andExpect(content().contentTypeCompatibleWith(MediaType.APPLICATION_PROBLEM_JSON))
                .andExpect(jsonPath("$.errorCode").value("DUPLICATE_REFERENCE"));

        // 422 Saldo tidak cukup
        String overdraftJson = """
                {
                  "referenceId": "TRX-2026-102",
                  "sourceAccount": "KN-03000003",
                  "targetAccount": "KN-02000002",
                  "amountIdr": 900000.00
                }
                """;
        mockMvc.perform(post("/api/v1/transfers")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(overdraftJson))
                .andExpect(status().is(422))
                .andExpect(content().contentTypeCompatibleWith(MediaType.APPLICATION_PROBLEM_JSON))
                .andExpect(jsonPath("$.errorCode").value("INSUFFICIENT_BALANCE"));

        // 404 Rekening tidak terdaftar
        mockMvc.perform(get("/api/v1/accounts/KN-09999999"))
                .andExpect(status().isNotFound())
                .andExpect(content().contentTypeCompatibleWith(MediaType.APPLICATION_PROBLEM_JSON))
                .andExpect(jsonPath("$.errorCode").value("ACCOUNT_NOT_FOUND"));

        // 500 Tersanitasi tanpa kebocoran pesan internal
        String crashBody = mockMvc.perform(post("/api/v1/diagnostics/crash"))
                .andExpect(status().isInternalServerError())
                .andExpect(content().contentTypeCompatibleWith(MediaType.APPLICATION_PROBLEM_JSON))
                .andReturn()
                .getResponse()
                .getContentAsString();
        assertThat(crashBody).doesNotContain("CORE-LEDGER-DB-02");
    }

    @Test
    void menyajikanDokumenOpenApiDanSwaggerUi() throws Exception {
        mockMvc.perform(get("/v3/api-docs"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.info.title").value("PT Bank Kenari Contoh — Transfer & Account Validation API"))
                .andExpect(jsonPath("$.paths['/api/v1/transfers']").exists())
                .andExpect(jsonPath("$.components.schemas.TransferRequest").exists());

        mockMvc.perform(get("/swagger-ui/index.html"))
                .andExpect(status().isOk());
    }
}
