package com.example.belajar.arch;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MockMvc;

import java.math.BigDecimal;

import static org.junit.jupiter.api.Assertions.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringBootTest
@AutoConfigureMockMvc
class BankArchApplicationTests {

    @Autowired
    private MockMvc mockMvc;

    @Test
    void useCaseMurniBerjalanTanpaSpringContext() {
        var port = new PostingPorts.InMemoryLedgerPort();
        var uc = new WithdrawCashUseCase(port);

        var ok = uc.execute(new PostingPorts.WithdrawCommand("9010000017", new BigDecimal("200000.00")));
        assertTrue(ok.success());
        assertEquals("00", ok.responseCode());
        assertEquals(0, new BigDecimal("800000.00").compareTo(ok.remainingBalance()));

        var fail = uc.execute(new PostingPorts.WithdrawCommand("9010000017", new BigDecimal("760000.00")));
        assertFalse(fail.success());
        assertEquals("51", fail.responseCode());
    }

    @Test
    void aclIso8583MenerjemahkanFrameKeUseCaseViaMockMvc() throws Exception {
        mockMvc.perform(post("/api/v1/arch/atm-acl/withdraw")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"de3\":\"011000\",\"de4\":\"000000250000\",\"de102\":\"9010000017\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.success").value(true))
                .andExpect(jsonPath("$.responseCode").value("00"));
    }
}
