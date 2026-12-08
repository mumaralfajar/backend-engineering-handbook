package com.example.belajar.latihan1;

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
class DepositValidationAppTest {

    @Autowired
    private MockMvc mockMvc;

    @Test
    void menolakNominalDiBawahMinimumDanMenerimaBigDecimalPresisi() throws Exception {
        mockMvc.perform(post("/deposits")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"slipCode\":\"BAD\",\"amountIdr\":5000.123}"))
                .andExpect(status().isBadRequest());

        mockMvc.perform(post("/deposits")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"slipCode\":\"DEP-1001\",\"amountIdr\":125000.50}"))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.slipCode").value("DEP-1001"));
    }
}
