package com.example.belajar;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.test.web.servlet.MockMvc;

@SpringBootTest
@AutoConfigureMockMvc
class BankKotlinApplicationTests {

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private KotlinInteropBridgeService service;

    @Test
    void elvisNullSafetyAllOpenProxyDanSealedOutcomeBerfungsi() throws Exception {
        mockMvc.perform(get("/api/kotlin-bridge/null-safe"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.resolvedBranch").value("PUSAT-DEFAULT"));

        mockMvc.perform(get("/api/kotlin-bridge/proxy-check?hasAllOpenPlugin=false"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.cglibProxyReady").value(false));

        String s = service.describeOutcome(new KotlinInteropBridgeService.TransferSuccess("REF-1", 50_000L));
        assertEquals("SUCCESS:REF-1:50000", s);
    }
}
