package com.example.belajar.pipeline.latihan2;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.options;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import org.junit.jupiter.api.Test;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;
import org.springframework.web.bind.annotation.CrossOrigin;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RestController;

/** Membuktikan jebakannya: CORS hanya di Spring MVC, filter penolak ada di depannya. */
class MvcCorsPitfallTest {

    @RestController
    @CrossOrigin(origins = "https://mitra.example.com")
    static class AnnotatedRateController {

        @GetMapping("/api/v1/rates")
        String rates() {
            return "ok";
        }
    }

    @Test
    void preflightDitolakFilterTanpaHeaderCors() throws Exception {
        MockMvc mockMvc = MockMvcBuilders.standaloneSetup(new AnnotatedRateController())
                .addFilters(new ClientIdFilter())
                .build();

        mockMvc.perform(options("/api/v1/rates")
                        .header("Origin", "https://mitra.example.com")
                        .header("Access-Control-Request-Method", "GET")
                        .header("Access-Control-Request-Headers", "x-client-id"))
                .andExpect(status().isBadRequest())
                .andExpect(header().doesNotExist("Access-Control-Allow-Origin"));
    }
}
