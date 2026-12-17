package com.example.belajar.cicd;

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
class BankCicdApplicationTests {

    @Autowired
    private MockMvc mockMvc;

    @Test
    void gerbangSupplyChainMeluluskanDanMenolakSesuaiKebijakan() throws Exception {
        mockMvc.perform(post("/api/v1/cicd/evaluate")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {
                                  "domainCoveragePct": 85.0,
                                  "maxCvssScore": 4.3,
                                  "hasDocumentedWaiver": false,
                                  "hasSbom": true,
                                  "cosignSigned": true,
                                  "imageRef": "ghcr.io/kenari/corebanking@sha256:abc123"
                                }
                                """))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.passed").value(true));

        mockMvc.perform(post("/api/v1/cicd/evaluate")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {
                                  "domainCoveragePct": 72.0,
                                  "maxCvssScore": 8.1,
                                  "hasDocumentedWaiver": false,
                                  "hasSbom": false,
                                  "cosignSigned": false,
                                  "imageRef": "ghcr.io/kenari/corebanking:latest"
                                }
                                """))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.passed").value(false))
                .andExpect(jsonPath("$.reasons.length()").value(5));
    }
}
