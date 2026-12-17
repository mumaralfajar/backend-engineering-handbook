package com.example.belajar.security;

import com.nimbusds.jose.JWSAlgorithm;
import com.nimbusds.jose.JWSHeader;
import com.nimbusds.jose.crypto.MACSigner;
import com.nimbusds.jwt.JWTClaimsSet;
import com.nimbusds.jwt.SignedJWT;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MockMvc;

import java.nio.charset.StandardCharsets;
import java.time.Instant;
import java.util.Date;

import static org.hamcrest.Matchers.containsString;
import static org.hamcrest.Matchers.not;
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

    @Value("${app.auth.jwt-secret}")
    private String jwtSecret;

    @BeforeEach
    void resetState() {
        rateBucket.resetForTest();
        audit.clearForTest();
    }

    private String bearer(String sub) throws Exception {
        JWTClaimsSet claims = new JWTClaimsSet.Builder()
                .subject(sub)
                .expirationTime(Date.from(Instant.now().plusSeconds(900)))
                .build();
        SignedJWT jwt = new SignedJWT(new JWSHeader(JWSAlgorithm.HS256), claims);
        jwt.sign(new MACSigner(jwtSecret.getBytes(StandardCharsets.UTF_8)));
        return "Bearer " + jwt.serialize();
    }

    @Test
    void unauthDitolak401DanNikTidakValidDitolak400() throws Exception {
        mockMvc.perform(post("/api/v1/customers/nik-register")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"fullName\":\"Budi Santoso\",\"nik\":\"3171010101900001\"}"))
                .andExpect(status().isUnauthorized());

        mockMvc.perform(post("/api/v1/customers/nik-register")
                        .header(HttpHeaders.AUTHORIZATION, bearer("cs-901-a"))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"fullName\":\"Budi Santoso\",\"nik\":\"123\"}"))
                .andExpect(status().isBadRequest());
    }

    @Test
    void aesGcmMenghasilkanIvUnikDanBlindIndexCocokTanpaBocorkeResponse() throws Exception {
        String nik = "3171010101900001";
        String c1 = crypto.encryptNik(nik);
        String c2 = crypto.encryptNik(nik);
        assertNotEquals(c1, c2, "IV acak wajib menghasilkan ciphertext berbeda");
        assertEquals(nik, crypto.decryptNik(c1));

        mockMvc.perform(post("/api/v1/customers/nik-register")
                        .header(HttpHeaders.AUTHORIZATION, bearer("cs-901-a"))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"fullName\":\"Budi Santoso\",\"nik\":\"3171010101900001\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.maskedNik").value("3171********0001"))
                .andExpect(content().string(not(containsString("blindIndex"))));

        mockMvc.perform(post("/api/v1/customers/lookup-by-nik")
                        .header(HttpHeaders.AUTHORIZATION, bearer("cs-901-a"))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"nik\":\"3171010101900001\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.maskedNik").value("3171********0001"));
    }

    @Test
    void auditChainMendeteksiTamperingDanCheckpointMenahanRewriteSertaTruncation() throws Exception {
        audit.append("cs-901", "REGISTER_NIK:3171********0001");
        audit.append("teller-901", "DEPOSIT:5000000");
        KenariAuditChainService.SignedCheckpoint anchor = audit.createCheckpoint();

        mockMvc.perform(get("/api/v1/audit/verify")
                        .header(HttpHeaders.AUTHORIZATION, bearer("auditor-1")))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.chainValid").value(true));
        assertTrue(audit.verifyAgainstCheckpoint(anchor));

        // 1. Mutasi satu baris tanpa menghitung ulang hash -> verifyChain gagal
        audit.tamperEntryForTest(0, "FORGED_ACTION");
        assertFalse(audit.verifyChain());

        // 2. Penyerang menulis ulang seluruh rantai -> verifyChain() internal lulus, tetapi checkpoint anchor MENOLAK!
        audit.clearForTest();
        audit.append("cs-901", "REGISTER_NIK:3171********0001");
        audit.append("teller-901", "DEPOSIT:5000000");
        audit.rewriteEntireChainForTest(0, "FORGED_ACTION");
        assertTrue(audit.verifyChain(), "Tanpa anchor eksternal, rewrite penuh tetap lolos verifyChain");
        assertFalse(audit.verifyAgainstCheckpoint(anchor), "Anchor tertandatangani wajib mendeteksi rewrite penuh");

        // 3. Pemotongan baris terakhir (tail truncation) -> verifyChain() internal lulus, tetapi checkpoint anchor MENOLAK!
        audit.clearForTest();
        audit.append("cs-901", "REGISTER_NIK:3171********0001");
        audit.append("teller-901", "DEPOSIT:5000000");
        audit.truncateTailForTest();
        assertTrue(audit.verifyChain(), "Tanpa anchor eksternal, tail truncation tetap lolos verifyChain");
        assertFalse(audit.verifyAgainstCheckpoint(anchor), "Anchor tertandatangani wajib mendeteksi tail truncation");
    }

    @Test
    void rateLimitMengembalikan429DanHeaderPalsuTidakMembypass() throws Exception {
        String token = bearer("cs-rate-test");
        for (int i = 0; i < 3; i++) {
            mockMvc.perform(post("/api/v1/customers/nik-register")
                            .header(HttpHeaders.AUTHORIZATION, token)
                            .contentType(MediaType.APPLICATION_JSON)
                            .content("{\"fullName\":\"Siti\",\"nik\":\"3171010101900002\"}"))
                    .andExpect(status().isOk());
        }

        // Mengganti header X-Actor-Sub tidak boleh membypass rate limit aktor JWT
        mockMvc.perform(post("/api/v1/customers/nik-register")
                        .header(HttpHeaders.AUTHORIZATION, token)
                        .header("X-Actor-Sub", "aktor-palsu-lain")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"fullName\":\"Siti\",\"nik\":\"3171010101900002\"}"))
                .andExpect(status().isTooManyRequests())
                .andExpect(header().exists("Retry-After"));
    }
}
