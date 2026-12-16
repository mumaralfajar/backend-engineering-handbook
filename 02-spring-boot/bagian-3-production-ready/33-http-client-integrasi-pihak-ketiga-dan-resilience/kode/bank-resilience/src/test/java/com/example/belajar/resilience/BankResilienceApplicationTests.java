package com.example.belajar.resilience;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MockMvc;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringBootTest
@AutoConfigureMockMvc
class BankResilienceApplicationTests {

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private KenariBiFastGatewayService gateway;

    @BeforeEach
    void reset() {
        gateway.resetForTest();
    }

    @Test
    void timeoutMenjadiUnknownBukanFailedLaluDiselesaikanInquiry() throws Exception {
        mockMvc.perform(post("/api/v1/bifast/transfers")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"endToEndId\":\"E2E-100\",\"amount\":1500000,\"mode\":\"TIMEOUT\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("UNKNOWN"))
                .andExpect(jsonPath("$.escrowAccount").value("2-3000"))
                .andExpect(jsonPath("$.refunded").value(false));

        mockMvc.perform(post("/api/v1/bifast/transfers/E2E-100/inquire").param("result", "SUCCESS"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("SUCCESS"));
    }

    @Test
    void circuitBreakerTerbukaSaatKegagalanMelewatiAmbangDanWebhookDiverifikasi() throws Exception {
        for (int i = 1; i <= 4; i++) {
            mockMvc.perform(post("/api/v1/bifast/transfers")
                            .contentType(MediaType.APPLICATION_JSON)
                            .content("{\"endToEndId\":\"E2E-ERR-" + i + "\",\"amount\":500000,\"mode\":\"TIMEOUT\"}"))
                    .andExpect(status().isOk());
        }

        mockMvc.perform(post("/api/v1/bifast/transfers")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"endToEndId\":\"E2E-BLOCKED\",\"amount\":500000,\"mode\":\"OK\"}"))
                .andExpect(status().isServiceUnavailable());

        String body = "{\"endToEndId\":\"E2E-100\",\"status\":\"SUCCESS\"}";
        String sig = gateway.signForTest(body);

        mockMvc.perform(post("/api/v1/bifast/webhook")
                        .header("X-Signature", "invalid-sig")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(body))
                .andExpect(status().isUnauthorized());

        mockMvc.perform(post("/api/v1/bifast/webhook")
                        .header("X-Signature", sig)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(body))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.accepted").value(true));
    }
}
