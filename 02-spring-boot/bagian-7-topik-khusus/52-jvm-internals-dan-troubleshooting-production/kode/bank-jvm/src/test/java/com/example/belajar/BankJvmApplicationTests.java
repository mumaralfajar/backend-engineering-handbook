package com.example.belajar;

import static org.junit.jupiter.api.Assertions.assertEquals;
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
class BankJvmApplicationTests {

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private JvmDiagnosticsService service;

    @Test
    void snapshotMemoryGcHealthDanBoundedCacheBerfungsi() throws Exception {
        mockMvc.perform(get("/api/jvm/snapshot"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.deadlockCount").value(0));

        mockMvc.perform(post("/api/jvm/gc-health")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"pausesMs\":[10,20,250],\"sloMaxMs\":200}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.sloBreached").value(true));

        for (int i = 0; i < 150; i++) {
            service.cachePut("k" + i, "v" + i);
        }
        assertEquals(100, service.cacheSize());
    }
}
