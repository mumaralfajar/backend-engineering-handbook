package com.example.belajar.cqrs;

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
class BankCqrsApplicationTests {

    @Autowired
    private MockMvc mockMvc;

    @Test
    void commandMutasiMemproyeksikanReadModelStatement() throws Exception {
        mockMvc.perform(post("/api/cqrs/mutations")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"accountNumber\":\"9010000017\",\"type\":\"DEBIT\",\"amount\":1250000,\"note\":\"Tarik ATM\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.eventId").isNotEmpty());

        mockMvc.perform(post("/api/cqrs/mutations")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"accountNumber\":\"9010000017\",\"type\":\"CREDIT\",\"amount\":500000,\"note\":\"Setor Tunai\"}"))
                .andExpect(status().isOk());

        mockMvc.perform(get("/api/cqrs/statements/9010000017"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.length()").value(2))
                .andExpect(jsonPath("$[0].balanceAfter").value(8750000))
                .andExpect(jsonPath("$[1].balanceAfter").value(9250000));
    }
}
