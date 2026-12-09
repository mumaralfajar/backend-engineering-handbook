// File: kode/bank-data/src/test/java/com/example/belajar/bankdata/AccountApiIntegrationTest.java
package com.example.belajar.bankdata;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.content;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.example.belajar.bankdata.repository.AccountRepository;
import java.math.BigDecimal;
import java.sql.SQLException;
import java.util.List;
import java.util.concurrent.TimeUnit;
import org.junit.jupiter.api.AfterAll;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.Timeout;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.MediaType;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.test.json.JsonCompareMode;
import org.springframework.test.web.servlet.MockMvc;

@SpringBootTest
@AutoConfigureMockMvc
class AccountApiIntegrationTest {

    private static final String SCHEMA = PostgresSchemaSupport.newSchemaName();

    @DynamicPropertySource
    static void configureProperties(DynamicPropertyRegistry registry) {
        PostgresSchemaSupport.register(registry, SCHEMA);
    }

    @AfterAll
    static void cleanupSchema() throws SQLException {
        PostgresSchemaSupport.dropSchema(SCHEMA);
    }

    private static final String CUSTOMER_SEED = "01950100-0000-7000-8000-000000000001";

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private AccountRepository accountRepository;

    @Test
    void getAccountSeededMengembalikan200DenganSaldoPresisi() throws Exception {
        mockMvc.perform(get("/api/v1/accounts/9010000017"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.accountNumber").value("9010000017"))
                .andExpect(jsonPath("$.currency").value("IDR"))
                .andExpect(jsonPath("$.balance").value(15000000.00));
    }

    @Test
    void postAccountBaruLaluDuplikatMengembalikan201Dan409ProblemDetail() throws Exception {
        String body = """
                {
                  "accountNumber": "9040000088",
                  "customerId": "01950100-0000-7000-8000-000000000001",
                  "branchId": 1,
                  "productType": "GIRO",
                  "initialBalance": 5000000.00,
                  "dailyTransferLimit": 30000000.00
                }
                """;

        String dibuat = mockMvc.perform(post("/api/v1/accounts")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(body))
                .andExpect(status().isCreated())
                .andExpect(header().string("Location", "/api/v1/accounts/9040000088"))
                .andExpect(jsonPath("$.status").value("ACTIVE"))
                .andReturn().getResponse().getContentAsString();

        // Seluruh field harus sama dengan yang dibaca ulang, termasuk presisi openedAt dan updatedAt.
        mockMvc.perform(get("/api/v1/accounts/9040000088"))
                .andExpect(status().isOk())
                .andExpect(content().json(dibuat, JsonCompareMode.STRICT));

        mockMvc.perform(post("/api/v1/accounts")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(body))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.title").value("Konflik data rekening"));
    }

    @Test
    void patchDailyLimitMengubahNilaiViaDirtyChecking() throws Exception {
        mockMvc.perform(patch("/api/v1/accounts/9020000015/daily-limit")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                { "dailyTransferLimit": 65000000.00 }
                                """))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.dailyTransferLimit").value(65000000.00));

        mockMvc.perform(get("/api/v1/accounts/9020000015"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.dailyTransferLimit").value(65000000.00));
    }

    @Test
    void getBranchAccountsMengembalikanProjectionRingkas() throws Exception {
        mockMvc.perform(get("/api/v1/branches/1/accounts"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[0].accountNumber").value("9010000017"))
                .andExpect(jsonPath("$[0].productType").value("SAVINGS"));
    }

    @Test
    void nomorRekeningTidakValidDitolak400SebelumAdaBarisTersimpan() throws Exception {
        long sebelum = accountRepository.count();

        // Berspasi, hanya spasi, terlalu pendek setelah spasi, huruf, karakter NUL, dan null.
        for (String nomorJson : List.of(
                "\"9040 000004\"", "\"1     \"", "\"          \"", "\"ABCDEF1234\"", "\"904000\\u00000\"", "null")) {
            mockMvc.perform(post("/api/v1/accounts")
                            .contentType(MediaType.APPLICATION_JSON)
                            .content(bodyRekening(nomorJson, CUSTOMER_SEED, "1", "5000.00", "1000.00")))
                    .andExpect(status().isBadRequest())
                    .andExpect(content().contentTypeCompatibleWith(MediaType.APPLICATION_PROBLEM_JSON))
                    .andExpect(jsonPath("$.errors[0].field").value("accountNumber"));
        }

        assertEquals(sebelum, accountRepository.count());
    }

    @Test
    @Timeout(value = 30, unit = TimeUnit.SECONDS, threadMode = Timeout.ThreadMode.SEPARATE_THREAD)
    void nominalDiLuarNumeric19_2Ditolak400TanpaPembulatanDiamDiam() throws Exception {
        long sebelum = accountRepository.count();
        BigDecimal limitSebelum = accountRepository.findByAccountNumber("9010000017").orElseThrow().getDailyTransferLimit();

        // Melebihi 17 digit bulat, 3 angka desimal, eksponen ekstrem, negatif, dan null.
        for (String nominal : List.of(
                "100000000000000000000", "0.005", "1e100000000", "1e-100000000", "1e2147483647", "-1", "null")) {
            mockMvc.perform(post("/api/v1/accounts")
                            .contentType(MediaType.APPLICATION_JSON)
                            .content(bodyRekening("\"9040000096\"", CUSTOMER_SEED, "1", nominal, "1000.00")))
                    .andExpect(status().isBadRequest())
                    .andExpect(jsonPath("$.status").value(400));
            mockMvc.perform(post("/api/v1/accounts")
                            .contentType(MediaType.APPLICATION_JSON)
                            .content(bodyRekening("\"9040000096\"", CUSTOMER_SEED, "1", "5000.00", nominal)))
                    .andExpect(status().isBadRequest())
                    .andExpect(jsonPath("$.status").value(400));
            mockMvc.perform(patch("/api/v1/accounts/9010000017/daily-limit")
                            .contentType(MediaType.APPLICATION_JSON)
                            .content("{ \"dailyTransferLimit\": " + nominal + " }"))
                    .andExpect(status().isBadRequest())
                    .andExpect(jsonPath("$.status").value(400));
        }

        assertEquals(sebelum, accountRepository.count());
        assertEquals(limitSebelum,
                accountRepository.findByAccountNumber("9010000017").orElseThrow().getDailyTransferLimit());
    }

    @Test
    void nasabahAtauCabangTidakDikenalMengembalikan422BukanGalat500() throws Exception {
        long sebelum = accountRepository.count();

        mockMvc.perform(post("/api/v1/accounts")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(bodyRekening(
                                "\"9040000104\"", "00000000-0000-0000-0000-000000000000", "1", "5000.00", "1000.00")))
                .andExpect(status().is(422))
                .andExpect(content().contentTypeCompatibleWith(MediaType.APPLICATION_PROBLEM_JSON))
                .andExpect(jsonPath("$.title").value("Referensi data tidak dikenal"));

        mockMvc.perform(post("/api/v1/accounts")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(bodyRekening("\"9040000104\"", CUSTOMER_SEED, "999", "5000.00", "1000.00")))
                .andExpect(status().is(422))
                .andExpect(jsonPath("$.title").value("Referensi data tidak dikenal"));

        assertEquals(sebelum, accountRepository.count());
    }

    @Test
    void responsValidasiHanyaMemuatFieldDanPesanTanpaDetailInternal() throws Exception {
        mockMvc.perform(patch("/api/v1/accounts/9010000017/daily-limit")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{ \"dailyTransferLimit\": -1 }"))
                .andExpect(status().isBadRequest())
                .andExpect(content().contentTypeCompatibleWith(MediaType.APPLICATION_PROBLEM_JSON))
                .andExpect(jsonPath("$.title").value("Permintaan tidak valid"))
                .andExpect(jsonPath("$.detail").value("Satu atau lebih field tidak memenuhi aturan."))
                .andExpect(jsonPath("$.errors.length()").value(1))
                .andExpect(jsonPath("$.errors[0].field").value("dailyTransferLimit"))
                .andExpect(content().string(org.hamcrest.Matchers.not(
                        org.hamcrest.Matchers.containsString("com.example"))));
    }

    @Test
    void contentNegotiationDitolakSebelumRekeningDibuat() throws Exception {
        long sebelum = accountRepository.count();
        String body = bodyRekening("\"9040000112\"", CUSTOMER_SEED, "1", "5000.00", "1000.00");

        mockMvc.perform(post("/api/v1/accounts")
                        .contentType(MediaType.APPLICATION_JSON)
                        .accept(MediaType.APPLICATION_XML)
                        .content(body))
                .andExpect(status().isNotAcceptable());
        mockMvc.perform(post("/api/v1/accounts")
                        .contentType(MediaType.APPLICATION_JSON)
                        .accept(MediaType.parseMediaType("application/json;charset=ISO-8859-1"))
                        .content(body))
                .andExpect(status().isNotAcceptable());
        mockMvc.perform(post("/api/v1/accounts")
                        .contentType(MediaType.TEXT_PLAIN)
                        .content(body))
                .andExpect(status().isUnsupportedMediaType())
                .andExpect(content().contentTypeCompatibleWith(MediaType.APPLICATION_PROBLEM_JSON));

        assertEquals(sebelum, accountRepository.count());
    }

    private static String bodyRekening(
            String nomorJson, String customerId, String branchId, String saldo, String limit) {
        return """
                {
                  "accountNumber": %s,
                  "customerId": "%s",
                  "branchId": %s,
                  "productType": "SAVINGS",
                  "initialBalance": %s,
                  "dailyTransferLimit": %s
                }
                """.formatted(nomorJson, customerId, branchId, saldo, limit);
    }
}
