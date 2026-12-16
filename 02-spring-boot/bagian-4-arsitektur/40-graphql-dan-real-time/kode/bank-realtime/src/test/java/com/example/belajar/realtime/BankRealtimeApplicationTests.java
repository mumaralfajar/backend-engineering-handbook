package com.example.belajar.realtime;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.request;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MockMvc;

@SpringBootTest
@AutoConfigureMockMvc
class BankRealtimeApplicationTests {

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private SupervisorStreamService streamService;

    @Test
    void graphqlAuditBebasNPlusOneDanMenolakRoleTeller() throws Exception {
        mockMvc.perform(post("/api/v1/realtime/graphql")
                        .header("X-Role", "TELLER")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"accountNumbers\":[\"9010000017\"],\"first\":2}"))
                .andExpect(status().isForbidden());

        mockMvc.perform(post("/api/v1/realtime/graphql")
                        .header("X-Role", "AUDITOR")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"accountNumbers\":[\"9010000017\",\"9020000015\",\"9010000025\"],\"first\":2}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.dbQueryCount").value(2))
                .andExpect(jsonPath("$.accounts.length()").value(3))
                .andExpect(jsonPath("$.accounts[0].entries.length()").value(2))
                .andExpect(jsonPath("$.accounts[0].nextCursor").isNotEmpty());
    }

    @Test
    void sseDanBroadcastApprovalCabangBerjalan() throws Exception {
        mockMvc.perform(get("/api/v1/realtime/approvals/stream"))
                .andExpect(request().asyncStarted());

        mockMvc.perform(post("/api/v1/realtime/approvals/publish")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"ticketId\":\"APR-01\",\"branchCode\":\"901\",\"status\":\"PENDING_APPROVAL\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.ticketId").value("APR-01"));

        assertThat(streamService.topicHistory("901")).hasSize(1);
    }
}
