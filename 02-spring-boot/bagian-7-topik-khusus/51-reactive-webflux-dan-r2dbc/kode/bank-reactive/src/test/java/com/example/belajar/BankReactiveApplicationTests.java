package com.example.belajar;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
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
class BankReactiveApplicationTests {

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private ReactiveAdvisoryService service;

    @Test
    void backpressureDemandDanStackAdvisorBerfungsi() throws Exception {
        mockMvc.perform(post("/api/reactive/backpressure")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"items\":[\"A\",\"B\",\"C\",\"D\"],\"demand\":2}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.delivered.length()").value(2))
                .andExpect(jsonPath("$.bufferedRemaining").value(2));

        mockMvc.perform(get("/api/reactive/advise?workload=streaming-backpressure"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.recommended").value("WEBFLUX_R2DBC"));

        assertThrows(
                IllegalStateException.class,
                () -> service.guardEventLoopBlocking("reactor-http-nio-1", true));
        assertEquals("CACHED_FALLBACK", service.asyncWithFallback(true).join());
    }
}
