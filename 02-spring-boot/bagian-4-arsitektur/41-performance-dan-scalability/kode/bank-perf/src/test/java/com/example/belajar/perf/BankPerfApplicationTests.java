package com.example.belajar.perf;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.math.BigDecimal;
import java.util.concurrent.Executors;
import java.util.stream.IntStream;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.test.web.servlet.MockMvc;

@SpringBootTest
@AutoConfigureMockMvc
class BankPerfApplicationTests {

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private PerfBenchmarkService perfService;

    @Test
    void virtualThreadsDanHikariMemenuhiSla() throws Exception {
        mockMvc.perform(post("/api/v1/perf/virtual-threads/run").param("tasks", "100"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.completedTasks").value(100))
                .andExpect(jsonPath("$.withinSla").value(true));

        mockMvc.perform(get("/api/v1/perf/hikari/recommendation").param("cpuCores", "16"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.recommendedPoolSize").value(20));
    }

    @Test
    void hotAccountShardedKonsistenUntuk30KreditParalel() {
        try (var executor = Executors.newVirtualThreadPerTaskExecutor()) {
            var futures = IntStream.range(0, 30)
                    .mapToObj(i -> executor.submit(() ->
                            perfService.creditHotAccountSharded(i, new BigDecimal("10000"))))
                    .toList();
            for (var f : futures) {
                try {
                    f.get();
                } catch (Exception e) {
                    throw new RuntimeException(e);
                }
            }
        }
        assertThat(perfService.totalMerchantBalance()).isEqualByComparingTo(new BigDecimal("300000"));
    }
}
