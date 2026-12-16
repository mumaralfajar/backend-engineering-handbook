package com.example.belajar.filesnotif;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;

import java.nio.charset.StandardCharsets;
import java.time.Clock;
import java.time.Instant;
import java.time.ZoneOffset;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

import static org.junit.jupiter.api.Assertions.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@SpringBootTest
@AutoConfigureMockMvc
class BankFilesNotifApplicationTests {

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private KenariStatementNotifService service;

    @BeforeEach
    void reset() {
        service.resetForTest();
    }

    @Test
    void pdfTanpaNikDanPresignedUrlKedaluwarsaSetelah15Menit() throws Exception {
        Instant t0 = Instant.parse("2026-06-30T17:00:00Z");
        service.setClockForTest(Clock.fixed(t0, ZoneOffset.UTC));

        MvcResult res = mockMvc.perform(post("/api/v1/statements/generate")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"yyyy\":\"2026\",\"mm\":\"06\",\"accountNumber\":\"9010000017\",\"customerName\":\"Budi Santoso\",\"endingBalance\":10000000}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.objectKey").value("statements/2026/06/9010000017.pdf"))
                .andReturn();

        String json = res.getResponse().getContentAsString();
        Matcher m = Pattern.compile("\"presignedUrl\":\"([^\"]+)\"").matcher(json);
        assertTrue(m.find());
        String url = m.group(1);

        byte[] downloaded = mockMvc.perform(get(url))
                .andExpect(status().isOk())
                .andExpect(header().string("Content-Type", "application/pdf"))
                .andReturn()
                .getResponse()
                .getContentAsByteArray();

        assertTrue(service.isValidMagicByte(downloaded, "PDF"));
        assertFalse(new String(downloaded, StandardCharsets.UTF_8).contains("3171010101900001"));

        service.setClockForTest(Clock.fixed(t0.plusSeconds(901), ZoneOffset.UTC));
        mockMvc.perform(get(url))
                .andExpect(status().isForbidden());
    }

    @Test
    void magicByteDanNotifikasiIdempotenBerjalanBenar() throws Exception {
        assertFalse(service.isValidMagicByte("<html>not-pdf</html>".getBytes(StandardCharsets.UTF_8), "PDF"));
        assertTrue(service.isValidMagicByte(new byte[]{(byte) 0x89, 'P', 'N', 'G', 0x0D}, "PNG"));

        mockMvc.perform(post("/api/v1/notifications/send")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"notificationKey\":\"ESTMT:2026-06:9010000017\",\"recipientEmail\":\"budi@contoh.id\",\"subject\":\"E-Statement Juni\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.sent").value(true))
                .andExpect(jsonPath("$.outboxSize").value(1));

        mockMvc.perform(post("/api/v1/notifications/send")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"notificationKey\":\"ESTMT:2026-06:9010000017\",\"recipientEmail\":\"budi@contoh.id\",\"subject\":\"E-Statement Juni\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.sent").value(false))
                .andExpect(jsonPath("$.outboxSize").value(1));
    }
}
