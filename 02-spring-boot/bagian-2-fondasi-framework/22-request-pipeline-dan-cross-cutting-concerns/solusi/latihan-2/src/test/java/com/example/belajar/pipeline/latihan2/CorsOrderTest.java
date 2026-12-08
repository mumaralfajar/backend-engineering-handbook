package com.example.belajar.pipeline.latihan2;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.options;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.test.web.servlet.MockMvc;

@SpringBootTest
@AutoConfigureMockMvc
class CorsOrderTest {

    private static final String ORIGIN = "https://mitra.example.com";

    @Autowired
    MockMvc mockMvc;

    @Test
    void preflightTidakSampaiKeFilterClientId() throws Exception {
        mockMvc.perform(options("/api/v1/rates")
                        .header("Origin", ORIGIN)
                        .header("Access-Control-Request-Method", "GET")
                        .header("Access-Control-Request-Headers", "x-client-id"))
                .andExpect(status().isOk())
                .andExpect(header().string("Access-Control-Allow-Origin", ORIGIN));
    }

    @Test
    void penolakanTetapBisaDibacaBrowser() throws Exception {
        mockMvc.perform(get("/api/v1/rates").header("Origin", ORIGIN))
                .andExpect(status().isBadRequest())
                .andExpect(header().string("Access-Control-Allow-Origin", ORIGIN));
    }

    @Test
    void headerClientKosongAtauSpasiDitolak() throws Exception {
        mockMvc.perform(get("/api/v1/rates").header("Origin", ORIGIN).header("X-Client-Id", "   "))
                .andExpect(status().isBadRequest())
                .andExpect(header().string("Access-Control-Allow-Origin", ORIGIN));
    }

    @Test
    void requestLengkapBerhasil() throws Exception {
        mockMvc.perform(get("/api/v1/rates").header("Origin", ORIGIN).header("X-Client-Id", "mitra-1"))
                .andExpect(status().isOk())
                .andExpect(header().string("Access-Control-Allow-Origin", ORIGIN));
    }
}
