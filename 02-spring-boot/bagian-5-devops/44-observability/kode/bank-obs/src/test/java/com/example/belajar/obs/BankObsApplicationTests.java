package com.example.belajar.obs;

import static org.hamcrest.Matchers.containsString;
import static org.hamcrest.Matchers.not;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.content;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import io.micrometer.core.instrument.MeterRegistry;
import io.opentelemetry.api.common.AttributeKey;
import io.opentelemetry.sdk.testing.exporter.InMemorySpanExporter;
import io.opentelemetry.sdk.trace.data.SpanData;
import io.opentelemetry.sdk.trace.export.SimpleSpanProcessor;
import io.opentelemetry.sdk.trace.SpanProcessor;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.context.TestConfiguration;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Import;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MockMvc;

@SpringBootTest(properties = {
        "management.otlp.metrics.export.enabled=false",
        "management.opentelemetry.tracing.export.otlp.enabled=false"
})
@AutoConfigureMockMvc
@Import(BankObsApplicationTests.InMemoryTracingConfig.class)
class BankObsApplicationTests {

    @TestConfiguration(proxyBeanMethods = false)
    static class InMemoryTracingConfig {
        @Bean
        InMemorySpanExporter inMemorySpanExporter() {
            return InMemorySpanExporter.create();
        }

        @Bean
        SpanProcessor inMemorySpanProcessor(InMemorySpanExporter exporter) {
            return SimpleSpanProcessor.create(exporter);
        }
    }

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private InMemorySpanExporter spanExporter;

    @Autowired
    private MeterRegistry meterRegistry;

    @Test
    void traceIdMaskingNikPrometheusDanSloBerjalan() throws Exception {
        String traceId = "4bf92f3577b34da6a3ce929d0e0e4736";
        mockMvc.perform(post("/api/v1/obs/transactions/trace")
                        .header("traceparent", "00-" + traceId + "-00f067aa0ba902b7-01")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"channel\":\"TELLER\",\"nik\":\"3171000000000001\",\"amount\":250000}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.traceId").value(traceId))
                .andExpect(jsonPath("$.maskedNik").value("************0001"))
                .andExpect(jsonPath("$.logLine", not(containsString("3171000000000001"))));

        mockMvc.perform(get("/actuator/prometheus"))
                .andExpect(status().isOk())
                .andExpect(content().string(containsString("corebanking_transactions_total{type=\"TRANSFER\",channel=\"TELLER\",status=\"SUCCESS\"} 1")));

        mockMvc.perform(get("/api/v1/obs/slo").param("successRatePct", "99.7").param("p95Ms", "120"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.sloMet").value(true));

        SpanData span = spanExporter.getFinishedSpanItems().stream()
                .filter(s -> "corebanking.transaction.trace".equals(s.getName()))
                .findFirst()
                .orElseThrow();
        assertEquals(traceId, span.getTraceId());
        assertEquals("************0001", span.getAttributes().get(AttributeKey.stringKey("bank.nik.masked")));
        assertFalse(span.getAttributes().asMap().values().stream()
                .anyMatch(v -> String.valueOf(v).contains("3171000000000001")));

        assertNotNull(meterRegistry.find("corebanking_transactions").counter());
        assertTrue(meterRegistry.get("corebanking_transactions").counter().count() >= 1.0);
    }
}
