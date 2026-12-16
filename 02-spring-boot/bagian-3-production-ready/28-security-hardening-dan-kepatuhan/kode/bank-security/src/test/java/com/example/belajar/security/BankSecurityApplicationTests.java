package com.example.belajar.security;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MockMvc;

import static org.junit.jupiter.api.Assertions.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@SpringBootTest
@AutoConfigureMockMvc
class BankSecurityApplicationTests {

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private KenariNikCryptoService crypto;

    @Autowired
    private KenariAuditChainService audit;

    @Autowired
    private KenariRateBucketService rateBucket;

    @BeforeEach
    void resetState() {
        rateBucket.resetForTest();
        audit.clearForTest();
    }

    @Test
    void aesGcmMenghasilkanIvUnikDanBlindIndexCocok() throws Exception {
        String nik = "3171010101900001";
        String c1 = crypto.encryptNik(nik);
        String c2 = crypto.encryptNik(nik);
        assertNotEquals(c1, c2, "IV acak wajib menghasilkan ciphertext berbeda");
        assertEquals(nik, crypto.decryptNik(c1));

        mockMvc.perform(post("/api/v1/customers/nik-register")
                        .header("X-Actor-Sub", "cs-901-a")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"fullName\":\"Budi Santoso\",\"nik\":\"3171010101900001\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.maskedNik").value("3171********0001"));

        mockMvc.perform(get("/api/v1/customers/by-nik").param("nik", nik))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.maskedNik").value("3171********0001"));
    }

    @Test
    void auditChainMendeteksiTampering() throws Exception {
        audit.append("cs-901", "REGISTER_NIK:3171********0001");
        audit.append("teller-901", "DEPOSIT:5000000");

        mockMvc.perform(get("/api/v1/audit/verify"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.chainValid").value(true));

        audit.tamperEntryForTest(0, "FORGED_ACTION");

        mockMvc.perform(get("/api/v1/audit/verify"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.chainValid").value(false));
    }

    @Test
    void rateLimitMengembalikan429DanRetryAfter() throws Exception {
        for (int i = 0; i < 3; i++) {
            mockMvc.perform(post("/api/v1/customers/nik-register")
                            .header("X-Actor-Sub", "cs-rate-test")
                            .contentType(MediaType.APPLICATION_JSON)
                            .content("{\"fullName\":\"Siti\",\"nik\":\"3171010101900002\"}"))
                    .andExpect(status().isOk());
        }

        mockMvc.perform(post("/api/v1/customers/nik-register")
                        .header("X-Actor-Sub", "cs-rate-test")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"fullName\":\"Siti\",\"nik\":\"3171010101900002\"}"))
                .andExpect(status().isTooManyRequests())
                .andExpect(header().exists("Retry-After"));
    }
}
