package com.example.belajar.jobs;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.test.web.servlet.MockMvc;

import java.time.Duration;

import static org.junit.jupiter.api.Assertions.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringBootTest
@AutoConfigureMockMvc
class BankJobsApplicationTests {

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private KenariEodJobService eodService;

    @BeforeEach
    void reset() {
        eodService.resetForTest();
    }

    @Test
    void eodIdempotenDanRollBusinessDate() throws Exception {
        mockMvc.perform(post("/api/v1/eod/run").header("X-Worker-Id", "pod-a"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.accruedCount").value(2))
                .andExpect(jsonPath("$.skippedCount").value(0));

        mockMvc.perform(post("/api/v1/eod/run").header("X-Worker-Id", "pod-b").param("rollDate", "true"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.accruedCount").value(0))
                .andExpect(jsonPath("$.skippedCount").value(2))
                .andExpect(jsonPath("$.nextBusinessDate").value("2026-06-16"));

        mockMvc.perform(get("/api/v1/eod/status"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.businessDate").value("2026-06-16"))
                .andExpect(jsonPath("$.accrualRecords").value(2));
    }

    @Test
    void shedLockMenolakWorkerLainSaatLockAktifDanDlqMenampungGagal() throws Exception {
        assertTrue(eodService.tryAcquireLock("pod-utama", Duration.ofMinutes(5)));
        mockMvc.perform(post("/api/v1/eod/run").header("X-Worker-Id", "pod-cadangan"))
                .andExpect(status().isConflict());
        eodService.releaseLock("pod-utama");

        eodService.markAccountFailingForTest("9020000015");
        mockMvc.perform(post("/api/v1/eod/run").header("X-Worker-Id", "pod-utama"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.dlqCount").value(1));
    }
}
