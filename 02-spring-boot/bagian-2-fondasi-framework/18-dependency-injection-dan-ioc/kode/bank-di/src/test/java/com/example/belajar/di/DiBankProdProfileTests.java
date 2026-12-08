// File: bank-di/src/test/java/com/example/belajar/di/DiBankProdProfileTests.java
package com.example.belajar.di;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;

@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("prod")
class DiBankProdProfileTests {

    @Autowired
    private MockMvc mockMvc;

    @Test
    void activeProfileProd_MemilihProductionChannel() throws Exception {
        mockMvc.perform(get("/api/v1/di/channel"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.channelMode").value("BI-FAST-PRODUCTION"));
    }
}
