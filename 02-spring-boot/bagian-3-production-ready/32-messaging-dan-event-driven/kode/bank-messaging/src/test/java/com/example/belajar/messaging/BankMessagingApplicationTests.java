package com.example.belajar.messaging;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MockMvc;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringBootTest
@AutoConfigureMockMvc
class BankMessagingApplicationTests {

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private KenariOutboxMessagingService messaging;

    @BeforeEach
    void reset() {
        messaging.resetForTest();
    }

    @Test
    void outboxDispatchDanConsumerIdempotenSaatPengirimanDuplikat() throws Exception {
        mockMvc.perform(post("/api/v1/transactions/post-event")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"eventId\":\"ev-001\",\"accountNumber\":\"9010000017\",\"payload\":\"DEPOSIT:250000\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.topic").value("corebanking.transaction.posted.v1"));

        mockMvc.perform(post("/api/v1/outbox/dispatch").param("duplicate", "true"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.dispatched").value(1));

        mockMvc.perform(get("/api/v1/messaging/stats"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.deliveredSideEffects").value(1))
                .andExpect(jsonPath("$.processedCount").value(1));
    }

    @Test
    void eventGagalTigaKaliMasukDlt() throws Exception {
        messaging.markPoisonForTest("ev-poison");

        mockMvc.perform(post("/api/v1/transactions/post-event")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"eventId\":\"ev-poison\",\"accountNumber\":\"9020000015\",\"payload\":\"BROKEN\"}"))
                .andExpect(status().isOk());

        mockMvc.perform(post("/api/v1/outbox/dispatch"))
                .andExpect(status().isOk());

        mockMvc.perform(get("/api/v1/messaging/stats"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.dltCount").value(1))
                .andExpect(jsonPath("$.deliveredSideEffects").value(0));
    }
}
