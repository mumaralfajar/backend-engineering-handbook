package com.example.belajar.latihan4;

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
class PathVersionApiAppTest {

    @Autowired
    private MockMvc mockMvc;

    @Test
    void pathSegmentVersioning_MenyajikanV1V2DanMenolakV3() throws Exception {
        mockMvc.perform(get("/api/1.0/rates"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.depositoAnnualPct").value(4.25))
                .andExpect(jsonPath("$.currency").doesNotExist());

        mockMvc.perform(get("/api/2.0/rates"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.depositoAnnualPct").value(4.25))
                .andExpect(jsonPath("$.tenorLabel").value("12 Months"))
                .andExpect(jsonPath("$.currency").value("IDR"));

        mockMvc.perform(get("/api/3.0/rates"))
                .andExpect(status().isBadRequest());
    }
}
