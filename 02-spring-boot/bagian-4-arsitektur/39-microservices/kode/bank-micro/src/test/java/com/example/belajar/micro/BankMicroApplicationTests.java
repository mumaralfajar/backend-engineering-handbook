package com.example.belajar.micro;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MockMvc;

@SpringBootTest
@AutoConfigureMockMvc
class BankMicroApplicationTests {

    @Autowired
    private MockMvc mockMvc;

    @Test
    void sagaSuksesMencatatOutboxDenganTraceIdDanKompensasiMengembalikanSaldo() throws Exception {
        mockMvc.perform(post("/api/v1/micro/saga/bifast")
                        .header("X-Trace-Id", "trace-kenari-001")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"accountNumber\":\"9010000017\",\"targetBankCode\":\"991\",\"amount\":1500000,\"simulateFailure\":false}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("COMPLETED"))
                .andExpect(jsonPath("$.availableBalance").value(8500000))
                .andExpect(jsonPath("$.traceId").value("trace-kenari-001"));

        mockMvc.perform(get("/api/v1/micro/outbox"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.length()").value(1))
                .andExpect(jsonPath("$[0].traceId").value("trace-kenari-001"));

        mockMvc.perform(post("/api/v1/micro/saga/bifast")
                        .header("X-Trace-Id", "trace-kenari-002")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"accountNumber\":\"9010000017\",\"targetBankCode\":\"991\",\"amount\":2000000,\"simulateFailure\":true}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("COMPENSATED"))
                .andExpect(jsonPath("$.availableBalance").value(8500000));
    }

    @Test
    void gatewayRouteResolverMemetakanServiceTujuan() throws Exception {
        mockMvc.perform(get("/api/v1/micro/gateway/resolve")
                        .param("path", "/api/v1/notifications/email")
                        .header("X-Trace-Id", "trace-gw-1"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.targetService").value("notification-service"))
                .andExpect(jsonPath("$.traceId").value("trace-gw-1"));
    }
}
