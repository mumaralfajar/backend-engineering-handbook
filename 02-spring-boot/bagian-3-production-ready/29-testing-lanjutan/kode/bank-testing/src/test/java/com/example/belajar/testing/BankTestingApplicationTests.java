package com.example.belajar.testing;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MockMvc;

import java.lang.reflect.Field;
import java.time.Clock;
import java.time.Instant;
import java.time.ZoneOffset;
import java.util.Map;

import static org.junit.jupiter.api.Assertions.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringBootTest
@AutoConfigureMockMvc
class BankTestingApplicationTests {

    @Autowired
    private MockMvc mockMvc;

    @Test
    void validasiLuhnDanGetAccountViaMockMvc() throws Exception {
        mockMvc.perform(post("/api/v1/accounts/validate")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"accountNumber\":\"9010000017\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.luhnValid").value(true));

        mockMvc.perform(post("/api/v1/accounts/validate")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"accountNumber\":\"9010000018\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.luhnValid").value(false));

        mockMvc.perform(get("/api/v1/accounts/9020000015"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.branchCode").value("902"));

        mockMvc.perform(get("/api/v1/accounts/9010000018"))
                .andExpect(status().isBadRequest());
    }

    @Test
    void clockDeterministikDanKontrakBiFast() {
        Instant fixed = Instant.parse("2026-06-15T10:15:30Z");
        KenariAccountService svc = new KenariAccountService(
                new KenariAccountRepository(), Clock.fixed(fixed, ZoneOffset.UTC)
        );
        var created = svc.openAccount("9010000017", "901", 5_000_000L);
        assertEquals(fixed, created.openedAt());

        Map<String, Object> biFastPayload = Map.of(
                "endToEndId", "E2E-KENARI-001",
                "sourceAccount", "9010000017",
                "targetAccount", "9020000015",
                "amount", 2_500_000L,
                "status", "SETTLED"
        );
        assertDoesNotThrow(() -> BiFastContractVerifier.verifyTransferResponse(biFastPayload));
    }

    @Test
    void controllerTidakBolehMengaksesRepositoryLangsung() {
        for (Field f : KenariAccountController.class.getDeclaredFields()) {
            assertNotEquals(
                    KenariAccountRepository.class,
                    f.getType(),
                    "Aturan ArchUnit: controller wajib lewat service, bukan repository langsung"
            );
        }
    }
}
