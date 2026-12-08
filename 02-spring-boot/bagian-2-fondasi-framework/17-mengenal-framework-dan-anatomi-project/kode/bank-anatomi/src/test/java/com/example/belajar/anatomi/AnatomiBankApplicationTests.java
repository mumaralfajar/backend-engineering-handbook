// File: bank-anatomi/src/test/java/com/example/belajar/anatomi/AnatomiBankApplicationTests.java
package com.example.belajar.anatomi;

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
class AnatomiBankApplicationTests {

    @Autowired
    private MockMvc mockMvc;

    @Test
    void healthEndpoint_MengembalikanIdentitasBankKenari() throws Exception {
        mockMvc.perform(get("/api/v1/health"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.bankName").value("PT Bank Kenari Contoh"))
                .andExpect(jsonPath("$.bankCode").value("990"))
                .andExpect(jsonPath("$.status").value("UP"))
                .andExpect(jsonPath("$.timestampUtc").isNotEmpty());
    }

    @Test
    void productsEndpoint_MengembalikanDaftarDanDetailProduk() throws Exception {
        mockMvc.perform(get("/api/v1/products"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.length()").value(2))
                .andExpect(jsonPath("$[0].code").value("TAB-REGULER"))
                .andExpect(jsonPath("$[0].minBalance").value(50000.00));

        mockMvc.perform(get("/api/v1/products/TAB-MUDA"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.monthlyAdminFee").value(0.00));

        mockMvc.perform(get("/api/v1/products/TIDAK-ADA"))
                .andExpect(status().isNotFound());
    }

    @Test
    void branchesEndpoint_MengembalikanTigaZonaWaktuIndonesia() throws Exception {
        mockMvc.perform(get("/api/v1/branches"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.length()").value(3))
                .andExpect(jsonPath("$[0].timeZone").value("Asia/Jakarta"))
                .andExpect(jsonPath("$[1].timeZone").value("Asia/Makassar"))
                .andExpect(jsonPath("$[2].timeZone").value("Asia/Jayapura"));
    }
}
