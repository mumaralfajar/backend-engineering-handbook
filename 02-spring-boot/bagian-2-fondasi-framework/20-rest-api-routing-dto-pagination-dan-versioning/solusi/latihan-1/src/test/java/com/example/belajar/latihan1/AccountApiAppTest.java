package com.example.belajar.latihan1;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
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
class AccountApiAppTest {

    @Autowired
    private MockMvc mockMvc;

    @Test
    void postAndGet_Menghasilkan201LocationDan404SaatHilang() throws Exception {
        mockMvc.perform(get("/api/accounts/9999"))
                .andExpect(status().isNotFound());

        String location = mockMvc.perform(post("/api/accounts")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"ownerName\":\"Siti Aminah\",\"initialDepositIdr\":\"500000.00\"}"))
                .andExpect(status().isCreated())
                .andExpect(header().string("X-Bank-Branch", "PUSAT-01"))
                .andExpect(jsonPath("$.ownerName").value("Siti Aminah"))
                .andReturn()
                .getResponse()
                .getHeader("Location");

        mockMvc.perform(get(location).param("includeMaskedTier", "true"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.tier").value("***"));
    }
}
