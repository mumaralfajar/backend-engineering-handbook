package com.example.belajar.pipeline;

import static com.example.belajar.pipeline.ApiClient.transferJson;
import static org.assertj.core.api.Assertions.assertThat;
import static org.awaitility.Awaitility.await;

import java.util.List;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.system.CapturedOutput;
import org.springframework.boot.test.system.OutputCaptureExtension;
import org.springframework.boot.test.web.server.LocalServerPort;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT)
@ExtendWith(OutputCaptureExtension.class)
class CorrelationAndJsonLogTest {

    @LocalServerPort
    int port;

    private final JsonMapper json = JsonMapper.builder().build();

    @Test
    void headerDariClientDipakaiDanMunculDiSemuaLogJson(CapturedOutput output) {
        var response = new ApiClient(port).post("/api/v1/transfers", transferJson("TRX-10", "10000.00"),
                "X-Channel", "TELLER", "X-Correlation-Id", "teller-jkt-0001");

        assertThat(response.headers().firstValue("X-Correlation-Id")).contains("teller-jkt-0001");
        await().until(() -> jsonLines(output, "teller-jkt-0001").size() >= 4);

        List<JsonNode> lines = jsonLines(output, "teller-jkt-0001");
        assertThat(lines).extracting(line -> line.get("message").asString()).contains(
                "Transfer dibukukan",
                "Audit operasi",
                "Request selesai",
                "Bukti transfer dikirim (simulasi)");

        JsonNode booked = byMessage(lines, "Transfer dibukukan");
        assertThat(booked.get("operation").asString()).isEqualTo("transfer.create");
        assertThat(booked.get("referenceId").asString()).isEqualTo("TRX-10");
        assertThat(booked.get("@timestamp").asString()).endsWith("Z");
        assertThat(booked.at("/log/level").asString()).isEqualTo("INFO");
        assertThat(booked.at("/service/name").asString()).isEqualTo("bank-pipeline");

        // Task @Async berjalan di thread lain, tetapi konteksnya ikut.
        JsonNode async = byMessage(lines, "Bukti transfer dikirim (simulasi)");
        assertThat(async.at("/process/thread/name").asString())
                .isNotEqualTo(booked.at("/process/thread/name").asString());
        assertThat(async.get("operation").asString()).isEqualTo("transfer.create");

        JsonNode access = byMessage(lines, "Request selesai");
        assertThat(access.get("status").asInt()).isEqualTo(201);
        assertThat(access.get("path").asString()).isEqualTo("/api/v1/transfers");
        // operation sudah dibuang interceptor sebelum access log ditulis.
        assertThat(access.has("operation")).isFalse();
    }

    @Test
    void idDibuatBilaHeaderTidakAda() {
        var response = new ApiClient(port).post("/api/v1/transfers", transferJson("TRX-11", "10000.00"),
                "X-Channel", "TELLER");

        String id = response.headers().firstValue("X-Correlation-Id").orElseThrow();
        assertThat(UUID.fromString(id)).isNotNull();
    }

    @Test
    void headerYangTidakAmanDiganti() {
        var response = new ApiClient(port).post("/api/v1/transfers", transferJson("TRX-12", "10000.00"),
                "X-Channel", "TELLER", "X-Correlation-Id", "x".repeat(65));

        String id = response.headers().firstValue("X-Correlation-Id").orElseThrow();
        assertThat(UUID.fromString(id)).isNotNull();
    }

    private List<JsonNode> jsonLines(CapturedOutput output, String correlationId) {
        return output.getOut().lines()
                .filter(line -> line.startsWith("{") && line.endsWith("}"))
                .map(json::readTree)
                .filter(node -> node.has("correlationId")
                        && node.get("correlationId").asString().equals(correlationId))
                .toList();
    }

    private static JsonNode byMessage(List<JsonNode> lines, String message) {
        return lines.stream()
                .filter(line -> line.get("message").asString().equals(message))
                .findFirst()
                .orElseThrow();
    }
}
