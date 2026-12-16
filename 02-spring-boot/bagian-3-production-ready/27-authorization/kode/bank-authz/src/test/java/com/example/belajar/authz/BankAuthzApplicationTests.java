package com.example.belajar.authz;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;

import java.util.regex.Matcher;
import java.util.regex.Pattern;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringBootTest
@AutoConfigureMockMvc
class BankAuthzApplicationTests {

    @Autowired
    private MockMvc mockMvc;

    private String extractId(MvcResult result) throws Exception {
        String body = result.getResponse().getContentAsString();
        Matcher m = Pattern.compile("\"id\":\"([^\"]+)\"").matcher(body);
        if (!m.find()) {
            throw new IllegalStateException("ID tidak ditemukan: " + body);
        }
        return m.group(1);
    }

    @Test
    void tellerDitolakUbahProdukSementaraBackOfficeBerhasil() throws Exception {
        mockMvc.perform(put("/api/v1/products/TAB-KENARI")
                        .header("X-Actor-Role", "TELLER")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"dailyLimit\":75000000}"))
                .andExpect(status().isForbidden());

        mockMvc.perform(put("/api/v1/products/TAB-KENARI")
                        .header("X-Actor-Role", "BACK_OFFICE")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"dailyLimit\":75000000}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.dailyLimit").value(75000000));
    }

    @Test
    void makerCheckerDanIsolasiCabangDitegakkan() throws Exception {
        MvcResult debitRes = mockMvc.perform(post("/api/v1/transfers/high-value")
                        .header("X-Actor-Sub", "spv-901-a")
                        .header("X-Actor-Role", "SUPERVISOR")
                        .header("X-Actor-Branch", "901")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"type\":\"TRANSFER_DEBIT\",\"amount\":30000000}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("PENDING_APPROVAL"))
                .andExpect(jsonPath("$.holdPlaced").value(true))
                .andReturn();

        String txId = extractId(debitRes);

        mockMvc.perform(post("/api/v1/approvals/" + txId + "/approve")
                        .header("X-Actor-Sub", "spv-901-a")
                        .header("X-Actor-Role", "SUPERVISOR")
                        .header("X-Actor-Branch", "901"))
                .andExpect(status().isForbidden());

        mockMvc.perform(post("/api/v1/approvals/" + txId + "/approve")
                        .header("X-Actor-Sub", "spv-902-b")
                        .header("X-Actor-Role", "SUPERVISOR")
                        .header("X-Actor-Branch", "902"))
                .andExpect(status().isForbidden());

        mockMvc.perform(post("/api/v1/approvals/" + txId + "/approve")
                        .header("X-Actor-Sub", "spv-901-b")
                        .header("X-Actor-Role", "SUPERVISOR")
                        .header("X-Actor-Branch", "901"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("POSTED"))
                .andExpect(jsonPath("$.checkerSub").value("spv-901-b"));
    }

    @Test
    void setoranKreditBesarTidakMemasangHold() throws Exception {
        mockMvc.perform(post("/api/v1/transfers/high-value")
                        .header("X-Actor-Sub", "teller-901-1")
                        .header("X-Actor-Role", "TELLER")
                        .header("X-Actor-Branch", "901")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"type\":\"DEPOSIT\",\"amount\":150000000}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("PENDING_APPROVAL"))
                .andExpect(jsonPath("$.holdPlaced").value(false));
    }
}
