package com.example.corebanking;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;

import java.lang.reflect.Field;
import java.nio.charset.StandardCharsets;
import java.time.Clock;
import java.time.Instant;
import java.time.ZoneOffset;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

import static org.junit.jupiter.api.Assertions.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@SpringBootTest
@AutoConfigureMockMvc
class CoreBankingM2Test {

    @Autowired private MockMvc mockMvc;
    @Autowired private M2AuthAuthzService authz;
    @Autowired private M2SecurityCacheService secCache;
    @Autowired private M2AsyncIntegrationService asyncSvc;

    @BeforeEach
    void resetM2() {
        authz.resetForTest();
        secCache.resetForTest();
        asyncSvc.resetForTest();
    }

    private String extractField(MvcResult res, String field) throws Exception {
        Matcher m = Pattern.compile("\"" + field + "\":\"([^\"]+)\"").matcher(res.getResponse().getContentAsString());
        assertTrue(m.find(), "Field tidak ditemukan: " + field);
        return m.group(1);
    }

    @Test
    void authRbacMakerCheckerDanReversalM2() throws Exception {
        String tellerToken = authz.issueToken("teller-901", "TELLER", "901");
        String spv901Token = authz.issueToken("spv-901", "SUPERVISOR", "901");
        String spv902Token = authz.issueToken("spv-902", "SUPERVISOR", "902");

        mockMvc.perform(put("/api/v1/m2/products/TAB-REGULER")
                        .header("Authorization", "Bearer " + tellerToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"dailyLimit\":75000000}"))
                .andExpect(status().isForbidden());

        MvcResult depRes = mockMvc.perform(post("/api/v1/m2/transfers/high-value")
                        .header("Authorization", "Bearer " + tellerToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"txType\":\"DEPOSIT\",\"amount\":150000000}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("PENDING_APPROVAL"))
                .andExpect(jsonPath("$.holdPlaced").value(false))
                .andReturn();

        String approvalId = extractField(depRes, "id");

        mockMvc.perform(post("/api/v1/m2/approvals/" + approvalId + "/approve")
                        .header("Authorization", "Bearer " + spv902Token))
                .andExpect(status().isForbidden());

        mockMvc.perform(post("/api/v1/m2/approvals/" + approvalId + "/approve")
                        .header("Authorization", "Bearer " + spv901Token))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("POSTED"));

        mockMvc.perform(post("/api/v1/m2/reversals/TX-001")
                        .header("Authorization", "Bearer " + spv901Token))
                .andExpect(status().isOk());

        mockMvc.perform(post("/api/v1/m2/reversals/TX-001")
                        .header("Authorization", "Bearer " + spv901Token))
                .andExpect(status().isConflict());
    }

    @Test
    void nikEncryptionAuditChainRateLimitDanCachePolicyM2() throws Exception {
        String csToken = authz.issueToken("cs-901", "CS", "901");
        String boToken = authz.issueToken("bo-hq", "BACKOFFICE", "901");

        for (int i = 0; i < 3; i++) {
            mockMvc.perform(post("/api/v1/m2/customers/nik")
                            .header("Authorization", "Bearer " + csToken)
                            .contentType(MediaType.APPLICATION_JSON)
                            .content("{\"fullName\":\"Budi\",\"nik\":\"3171010101900001\"}"))
                    .andExpect(status().isOk())
                    .andExpect(jsonPath("$.maskedNik").value("3171********0001"));
        }

        mockMvc.perform(post("/api/v1/m2/customers/nik")
                        .header("Authorization", "Bearer " + csToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"fullName\":\"Budi\",\"nik\":\"3171010101900001\"}"))
                .andExpect(status().isTooManyRequests())
                .andExpect(header().string("Retry-After", "60"));

        var stored = secCache.findByNik("3171010101900001").orElseThrow();
        assertFalse(stored.nikEncrypted().contains("3171010101900001"));
        assertTrue(secCache.verifyAuditChain());
        secCache.tamperAuditForTest(0, "FORGED");
        assertFalse(secCache.verifyAuditChain());

        mockMvc.perform(get("/api/v1/m2/products/TAB-REGULER")).andExpect(status().isOk());
        mockMvc.perform(get("/api/v1/m2/products/TAB-REGULER")).andExpect(status().isOk());
        assertEquals(1, secCache.getProductSourceReads());

        mockMvc.perform(put("/api/v1/m2/products/TAB-REGULER")
                        .header("Authorization", "Bearer " + boToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"dailyLimit\":85000000}"))
                .andExpect(status().isOk());

        mockMvc.perform(get("/api/v1/m2/products/TAB-REGULER"))
                .andExpect(jsonPath("$.dailyLimit").value(85_000_000L));

        mockMvc.perform(get("/api/v1/m2/accounts/9010000017/balance"))
                .andExpect(status().isOk())
                .andExpect(header().string("Cache-Control", "no-store"));
    }

    @Test
    void eodOutboxBiFastStatementDanArchUnitRuleM2() throws Exception {
        mockMvc.perform(post("/api/v1/m2/eod/run"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.accruedCount").value(1))
                .andExpect(jsonPath("$.skippedCount").value(0));

        mockMvc.perform(post("/api/v1/m2/eod/run").param("rollDate", "true"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.accruedCount").value(0))
                .andExpect(jsonPath("$.skippedCount").value(1));

        asyncSvc.stageAndDispatchOutbox("ev-m2-1", "POSTED", true);
        assertEquals(1, asyncSvc.getEmailsSent());

        mockMvc.perform(post("/api/v1/m2/bifast/transfers")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"endToEndId\":\"E2E-M2-1\",\"mode\":\"TIMEOUT\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("UNKNOWN"))
                .andExpect(jsonPath("$.escrowAccount").value("2-3000"));

        Instant t0 = Instant.parse("2026-06-30T17:00:00Z");
        asyncSvc.setClockForTest(Clock.fixed(t0, ZoneOffset.UTC));
        MvcResult stRes = mockMvc.perform(post("/api/v1/m2/statements/generate")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"yyyy\":\"2026\",\"mm\":\"06\",\"accountNumber\":\"9010000017\",\"customerName\":\"Budi\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.objectKey").value("statements/2026/06/9010000017.pdf"))
                .andReturn();

        String url = extractField(stRes, "presignedUrl");
        byte[] pdf = mockMvc.perform(get(url))
                .andExpect(status().isOk())
                .andReturn()
                .getResponse()
                .getContentAsByteArray();
        assertTrue(new String(pdf, StandardCharsets.UTF_8).startsWith("%PDF-"));

        asyncSvc.setClockForTest(Clock.fixed(t0.plusSeconds(901), ZoneOffset.UTC));
        mockMvc.perform(get(url)).andExpect(status().isForbidden());

        for (Field f : M2Controller.class.getDeclaredFields()) {
            assertFalse(f.getType().getSimpleName().endsWith("Repository"),
                    "Aturan ArchUnit: M2Controller tidak boleh memegang Repository langsung");
        }
    }
}
