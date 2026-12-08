package com.example.belajar.pipeline;

import static com.example.belajar.pipeline.ApiClient.transferJson;
import static org.assertj.core.api.Assertions.assertThat;
import static org.awaitility.Awaitility.await;

import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.web.server.LocalServerPort;

@SpringBootTest(
        webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT,
        properties = "logging.level.com.example.belajar.pipeline=DEBUG")
class PipelineOrderTest {

    @LocalServerPort
    int port;

    private ApiClient api;
    private LogCapture logs;

    @BeforeEach
    void setUp() {
        api = new ApiClient(port);
        logs = LogCapture.attach();
    }

    @AfterEach
    void tearDown() {
        logs.close();
    }

    private void awaitAccessLog() {
        // Access log ditulis setelah response terkirim, jadi test harus menunggu.
        await().until(() -> !logs.withMessage("Request selesai").isEmpty());
    }

    @Test
    void urutanSaatSukses() {
        var response = api.post("/api/v1/transfers", transferJson("TRX-1", "10000.00"), "X-Channel", "TELLER");
        awaitAccessLog();

        assertThat(response.statusCode()).isEqualTo(201);
        assertThat(logs.pipelineSteps()).containsExactly(
                "filter masuk",
                "interceptor preHandle",
                "aspect masuk",
                "service",
                "aspect keluar",
                "interceptor postHandle",
                "interceptor afterCompletion",
                "filter keluar");
    }

    @Test
    void exceptionBisnisMelewatiPostHandle() {
        var response = api.post("/api/v1/transfers", transferJson("TRX-2", "99000000.00"), "X-Channel", "TELLER");
        awaitAccessLog();

        assertThat(response.statusCode()).isEqualTo(422);
        assertThat(logs.pipelineSteps()).containsExactly(
                "filter masuk",
                "interceptor preHandle",
                "aspect masuk",
                "service",
                "aspect keluar",
                "exception handler",
                "interceptor afterCompletion",
                "filter keluar");
        assertThat(LogCapture.keyValue(logs.withMessage("Audit operasi").getFirst(), "outcome"))
                .isEqualTo("FAILED");
    }

    @Test
    void validasiGagalSebelumAspect() {
        var response = api.post("/api/v1/transfers", transferJson("TRX-3", "1.00"), "X-Channel", "TELLER");
        awaitAccessLog();

        assertThat(response.statusCode()).isEqualTo(400);
        assertThat(response.body()).contains("correlationId");
        assertThat(logs.pipelineSteps()).containsExactly(
                "filter masuk",
                "interceptor preHandle",
                "interceptor afterCompletion",
                "filter keluar");
    }

    @Test
    void filterYangShortCircuitTidakSampaiInterceptor() {
        var response = api.post("/api/v1/transfers", transferJson("TRX-4", "10000.00"));
        awaitAccessLog();

        assertThat(response.statusCode()).isEqualTo(400);
        assertThat(response.headers().firstValue("Content-Type").orElseThrow())
                .startsWith("application/problem+json");
        assertThat(response.body()).contains("Kanal tidak dikenal", "correlationId");
        assertThat(logs.pipelineSteps()).containsExactly("filter masuk", "filter keluar");
    }

    @Test
    void pathTidakDikenalTetapMelewatiInterceptor() {
        var response = api.post("/api/v1/tidak-ada", "{}", "X-Channel", "TELLER");
        awaitAccessLog();

        assertThat(response.statusCode()).isEqualTo(404);
        assertThat(logs.pipelineSteps()).containsExactly(
                "filter masuk",
                "interceptor preHandle",
                "interceptor afterCompletion",
                "filter keluar");
    }
}
