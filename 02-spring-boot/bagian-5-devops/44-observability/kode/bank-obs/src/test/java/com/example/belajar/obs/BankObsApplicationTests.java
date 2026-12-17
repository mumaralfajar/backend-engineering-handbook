package com.example.belajar.obs;

import static org.hamcrest.Matchers.containsString;
import static org.hamcrest.Matchers.not;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.content;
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
class BankObsApplicationTests {

    @Autowired
    private MockMvc mockMvc;

    @Test
    void traceIdMaskingNikPrometheusDanSloBerjalan() throws Exception {
        String traceId = "4bf92f3577b34da6a3ce929d0e0e4736";
        mockMvc.perform(post("/api/v1/obs/transactions/trace")
                        .header("traceparent", "00-" + traceId + "-00f067aa0ba902b7-01")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"channel\":\"TELLER\",\"nik\":\"3171000000000001\",\"amount\":250000}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.traceId").value(traceId))
                .andExpect(jsonPath("$.maskedNik").value("************0001"))
                .andExpect(jsonPath("$.logLine", not(containsString("3171000000000001"))));

        mockMvc.perform(get("/actuator/prometheus"))
                .andExpect(status().isOk())
                .andExpect(content().string(containsString("corebanking_transactions_total{type=\"TRANSFER\",channel=\"TELLER\",status=\"SUCCESS\"} 1")));

        mockMvc.perform(get("/api/v1/obs/slo").param("successRatePct", "99.7").param("p95Ms", "120"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.sloMet").value(true));
    }
}
