package com.example.belajar;

import static org.hamcrest.Matchers.containsString;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.content;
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
class BankLegacyApplicationTests {

    @Autowired
    private MockMvc mockMvc;

    @Test
    void iso8583TarikTunaiReversalDanMaskingPanBerfungsi() throws Exception {
        mockMvc.perform(post("/api/legacy/iso8583")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"mti\":\"0200\",\"processingCode\":\"011000\",\"pan\":\"6274120000001234\",\"amountIdr\":500000,\"stan\":\"000101\",\"pinValid\":true}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.mti").value("0210"))
                .andExpect(jsonPath("$.de39").value("00"))
                .andExpect(jsonPath("$.de2Masked").value("627412******1234"))
                .andExpect(jsonPath("$.pinLogged").value(false));

        // Reversal 0420 membalik saldo
        mockMvc.perform(post("/api/legacy/iso8583")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"mti\":\"0420\",\"processingCode\":\"011000\",\"pan\":\"6274120000001234\",\"amountIdr\":500000,\"stan\":\"000101\",\"pinValid\":true}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.mti").value("0430"))
                .andExpect(jsonPath("$.de39").value("00"));

        // Cek saldo kembali 2_000_000
        mockMvc.perform(post("/api/legacy/iso8583")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"mti\":\"0200\",\"processingCode\":\"311000\",\"pan\":\"6274120000001234\",\"amountIdr\":0,\"stan\":\"000102\",\"pinValid\":true}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.balanceIdr").value(2_000_000));
    }

    @Test
    void soapBalanceSftpReconcileDanStranglerRouteBerfungsi() throws Exception {
        mockMvc.perform(post("/api/legacy/soap/balance")
                        .contentType(MediaType.APPLICATION_XML)
                        .content("<Envelope><Body><AccountNumber>1001001</AccountNumber></Body></Envelope>"))
                .andExpect(status().isOk())
                .andExpect(content().string(containsString("<AvailableBalance>5000000.00</AvailableBalance>")));

        mockMvc.perform(post("/api/legacy/sftp/reconcile")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"internal\":{\"REF-1\":\"100000.00\"},\"csvLines\":[\"ref,amount\",\"REF-1,95000.00\"]}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("COMPLETED_WITH_EXCEPTIONS"));

        mockMvc.perform(get("/api/legacy/strangler/CAB-BDG-01"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.target").value("spring-boot-core"));
    }
}
