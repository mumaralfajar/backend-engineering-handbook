package com.example.corebanking;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.request;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.example.corebanking.M3ArchitectureDomainService.M3AccountAggregate;
import com.example.corebanking.M3ArchitectureDomainService.M3AccountNumber;
import com.example.corebanking.M3ArchitectureDomainService.M3JournalEntryAggregate;
import com.example.corebanking.M3ArchitectureDomainService.M3JournalLine;
import com.example.corebanking.M3ArchitectureDomainService.M3Money;
import com.example.corebanking.M3ArchitectureDomainService.M3Side;
import java.math.BigDecimal;
import java.util.List;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MockMvc;

@SpringBootTest
@AutoConfigureMockMvc
class CoreBankingM3Test {

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private M2AuthAuthzService authzService;

    @Autowired
    private M3MicroRealtimePerfService microRealtimeService;

    @Test
    void aggregateInvariantDanJournalSeimbangTerjaga() {
        M3AccountAggregate agg = new M3AccountAggregate(new M3AccountNumber("9010000017"), M3Money.idr(100_000L));
        assertThatThrownBy(() -> agg.debit(M3Money.idr(60_000L)))
                .isInstanceOf(IllegalStateException.class)
                .hasMessageContaining("BR-08");

        assertThatThrownBy(() -> M3JournalEntryAggregate.balanced("JRN-ERR", List.of(
                new M3JournalLine(new M3AccountNumber("9010000017"), M3Side.DEBIT, M3Money.idr(100_000L)),
                new M3JournalLine(new M3AccountNumber("9020000015"), M3Side.CREDIT, M3Money.idr(50_000L))
        ))).isInstanceOf(IllegalStateException.class);
    }

    @Test
    void modulithCqrsCdcDanFraudVelocityBerjalanSesuaiKontrak() throws Exception {
        mockMvc.perform(get("/api/v1/m3/modulith/verify"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.valid").value(true))
                .andExpect(jsonPath("$.modules.length()").value(8));

        // Pause CDC, kirim 6 debit (> 5 dalam 10 menit -> 1 alert VELOCITY_COUNT BR-34)
        mockMvc.perform(post("/api/v1/m3/cdc/pause"))
                .andExpect(status().isOk());

        for (int i = 1; i <= 6; i++) {
            mockMvc.perform(post("/api/v1/m3/accounts/debit")
                            .contentType(MediaType.APPLICATION_JSON)
                            .content("{\"accountNumber\":\"9010000017\",\"amount\":100000,\"note\":\"Tx " + i + "\"}"))
                    .andExpect(status().isOk());
        }

        // CQRS read model statement terproyeksi
        mockMvc.perform(get("/api/v1/m3/statements/9010000017"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.length()").value(6));

        // Resume CDC mengirim seluruh event tertunda tanpa hilang
        mockMvc.perform(post("/api/v1/m3/cdc/resume"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.flushedEvents").value(6));

        // Fraud velocity alert tepat 1 walau ada 6 transaksi
        mockMvc.perform(get("/api/v1/m3/fraud/alerts"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.length()").value(1))
                .andExpect(jsonPath("$[0].ruleCode").value("VELOCITY_COUNT"));

        assertThat(microRealtimeService.deliveredNotifications()).hasSize(6);
    }

    @Test
    void graphqlAuditSseDanHotAccountBurstMemenuhiSla() throws Exception {
        String tellerTok = "Bearer " + authzService.issueToken("teller-m3", "TELLER", "901");
        String auditorTok = "Bearer " + authzService.issueToken("auditor-m3", "AUDITOR", "000");

        mockMvc.perform(post("/api/v1/m3/graphql")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"accountNumbers\":[\"9010000017\"],\"first\":2}"))
                .andExpect(status().isUnauthorized());

        mockMvc.perform(post("/api/v1/m3/graphql")
                        .header("Authorization", tellerTok)
                        .header("X-Role", "AUDITOR")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"accountNumbers\":[\"9010000017\"],\"first\":2}"))
                .andExpect(status().isForbidden());

        mockMvc.perform(post("/api/v1/m3/graphql")
                        .header("Authorization", auditorTok)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"accountNumbers\":[\"9010000017\",\"9020000015\"],\"first\":2}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.dbQueryCount").value(2))
                .andExpect(jsonPath("$.accounts[0].entries.length()").value(2))
                .andExpect(jsonPath("$.accounts[0].nextCursor").isNotEmpty());

        mockMvc.perform(get("/api/v1/m3/approvals/stream"))
                .andExpect(request().asyncStarted());

        mockMvc.perform(post("/api/v1/m3/approvals/broadcast")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"ticketId\":\"APR-M3-01\",\"status\":\"PENDING_APPROVAL\"}"))
                .andExpect(status().isOk());

        mockMvc.perform(post("/api/v1/m3/perf/hot-account-burst")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"parallelCredits\":30,\"amountPerCredit\":10000}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.processedCount").value(30))
                .andExpect(jsonPath("$.totalMerchantBalance").value(300000));
    }
}
