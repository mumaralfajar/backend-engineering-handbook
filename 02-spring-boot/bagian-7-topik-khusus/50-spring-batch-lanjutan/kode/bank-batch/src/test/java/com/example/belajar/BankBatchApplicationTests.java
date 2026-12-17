package com.example.belajar;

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
class BankBatchApplicationTests {

    @Autowired
    private MockMvc mockMvc;

    @Test
    void eodRestartableTidakMengulangStepSelesaiDanMenahanDateSaatSelisihGl() throws Exception {
        mockMvc.perform(post("/api/batch/eod/run")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"businessDate\":\"2026-12-17\",\"simulateCrash\":true}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("FAILED"))
                .andExpect(jsonPath("$.businessDateAdvanced").value(false));

        // Restart dengan selisih GL: AKRUAL tidak diulang (akrualRuns == 1), businessDate ditahan
        mockMvc.perform(post("/api/batch/eod/run")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"businessDate\":\"2026-12-17\",\"simulateCrash\":false,\"gl2100\":\"999999.00\",\"gl2110\":\"5000.00\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("COMPLETED_WITH_EXCEPTIONS"))
                .andExpect(jsonPath("$.businessDateAdvanced").value(false))
                .andExpect(jsonPath("$.akrualRuns").value(1));

        // Rekonsiliasi cocok -> business date maju
        mockMvc.perform(post("/api/batch/eod/run")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"businessDate\":\"2026-12-17\",\"simulateCrash\":false,\"gl2100\":\"1000000.00\",\"gl2110\":\"5000.00\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("COMPLETED"))
                .andExpect(jsonPath("$.businessDateAdvanced").value(true))
                .andExpect(jsonPath("$.akrualRuns").value(1));
    }
}
