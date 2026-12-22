package com.example.belajar;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import org.junit.jupiter.api.Test;
import org.springframework.batch.core.BatchStatus;
import org.springframework.batch.core.job.Job;
import org.springframework.batch.core.job.JobExecution;
import org.springframework.batch.core.job.parameters.JobParametersBuilder;
import org.springframework.batch.core.launch.JobOperator;
import org.springframework.batch.core.step.StepExecution;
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

    @Autowired
    private JobOperator jobOperator;

    @Autowired
    private Job kenariEodJob;

    @Autowired
    private KenariEodJobConfig.AccrualCollector accrualCollector;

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

    @Test
    void springBatchChunkJobTerekamDiH2JobRepository() throws Exception {
        accrualCollector.reset();
        var params = new JobParametersBuilder()
                .addString("businessDate", "2026-12-17")
                .toJobParameters();

        JobExecution execution = jobOperator.start(kenariEodJob, params);
        assertEquals(BatchStatus.COMPLETED, execution.getStatus());
        assertFalse(execution.getStepExecutions().isEmpty());

        StepExecution step = execution.getStepExecutions().iterator().next();
        assertEquals("accrualChunkStep", step.getStepName());
        assertEquals(3L, step.getReadCount());
        assertEquals(3L, step.getWriteCount());
        assertEquals(3, accrualCollector.getProcessedCount());
    }
}
