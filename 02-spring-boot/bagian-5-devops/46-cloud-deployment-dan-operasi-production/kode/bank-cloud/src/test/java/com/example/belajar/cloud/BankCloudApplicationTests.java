package com.example.belajar.cloud;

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
class BankCloudApplicationTests {

    @Autowired
    private MockMvc mockMvc;

    @Test
    void expandContractShedLockDanDrComplianceBerjalan() throws Exception {
        mockMvc.perform(post("/api/v1/cloud/migrations/check")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"sql\":\"ALTER TABLE customers ADD COLUMN first_name TEXT;\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.safe").value(true));

        mockMvc.perform(post("/api/v1/cloud/migrations/check")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"sql\":\"ALTER TABLE customers DROP COLUMN full_name;\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.safe").value(false));

        mockMvc.perform(post("/api/v1/cloud/eod/lock").param("businessDate", "2026-12-17"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.acquired").value(true));

        mockMvc.perform(post("/api/v1/cloud/eod/lock").param("businessDate", "2026-12-17"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.acquired").value(false));

        mockMvc.perform(get("/api/v1/cloud/dr/check-rpo-rto").param("rpoMinutes", "10").param("rtoMinutes", "45"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.compliant").value(true));

        mockMvc.perform(get("/api/v1/cloud/flags/bifast-v2"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.enabled").value(true));
    }
}
