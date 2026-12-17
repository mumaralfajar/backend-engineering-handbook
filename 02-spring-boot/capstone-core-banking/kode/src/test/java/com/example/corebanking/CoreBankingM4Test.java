package com.example.corebanking;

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
class CoreBankingM4Test {

    @Autowired
    private MockMvc mockMvc;

    @Test
    void artefakDevopsM4LengkapDanTervalidasi() throws Exception {
        mockMvc.perform(get("/api/v1/m4/ops/verify-artifacts"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.allExist").value(true))
                .andExpect(jsonPath("$.dockerLayeredNonRoot").value(true))
                .andExpect(jsonPath("$.composeCorebankingProfile").value(true))
                .andExpect(jsonPath("$.helmHasProbesAndHpa").value(true));
    }

    @Test
    void healthObservabilityExpandContractDanShedLockEodBerjalan() throws Exception {
        mockMvc.perform(get("/api/v1/m4/health/liveness"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("UP"));

        mockMvc.perform(get("/api/v1/m4/health/readiness"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("UP"));

        String traceId = "4bf92f3577b34da6a3ce929d0e0e4736";
        mockMvc.perform(post("/api/v1/m4/trace/transfer")
                        .header("traceparent", "00-" + traceId + "-00f067aa0ba902b7-01")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"nik\":\"3171000000000001\",\"channel\":\"TELLER\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.traceId").value(traceId))
                .andExpect(jsonPath("$.logEntry", not(containsString("3171000000000001"))));

        mockMvc.perform(get("/api/v1/m4/metrics"))
                .andExpect(status().isOk())
                .andExpect(content().string(containsString("corebanking_transactions_total")))
                .andExpect(content().string(containsString("corebanking_eod_duration_seconds")));

        mockMvc.perform(post("/api/v1/m4/ops/migrations/check")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"sql\":\"ALTER TABLE customers ADD COLUMN first_name TEXT;\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.safe").value(true));

        mockMvc.perform(post("/api/v1/m4/ops/migrations/check")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"sql\":\"ALTER TABLE customers DROP COLUMN full_name;\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.safe").value(false));

        mockMvc.perform(post("/api/v1/m4/ops/eod/trigger").param("businessDate", "2026-12-17"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.executed").value(true));

        mockMvc.perform(post("/api/v1/m4/ops/eod/trigger").param("businessDate", "2026-12-17"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.executed").value(false));
    }
}
