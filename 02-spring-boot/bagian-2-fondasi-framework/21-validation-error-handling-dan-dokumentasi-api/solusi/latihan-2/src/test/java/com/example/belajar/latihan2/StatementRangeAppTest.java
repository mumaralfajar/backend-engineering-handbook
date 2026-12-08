package com.example.belajar.latihan2;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MockMvc;

@SpringBootTest
@AutoConfigureMockMvc
class StatementRangeAppTest {

    @Autowired
    private MockMvc mockMvc;

    @Test
    void menolakCabangAsingAtauRentangTanggalTerbalik() throws Exception {
        mockMvc.perform(post("/statements/query")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"branch\":\"XYZ\",\"fromDate\":\"2026-05-10\",\"toDate\":\"2026-05-01\"}"))
                .andExpect(status().isBadRequest());

        mockMvc.perform(post("/statements/query")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"branch\":\"JKT\",\"fromDate\":\"2026-05-01\",\"toDate\":\"2026-05-10\"}"))
                .andExpect(status().isOk());
    }
}
