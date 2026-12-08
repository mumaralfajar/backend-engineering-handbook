package com.example.belajar.pipeline;

import static com.example.belajar.pipeline.ApiClient.transferJson;
import static org.assertj.core.api.Assertions.assertThat;
import static org.awaitility.Awaitility.await;

import org.junit.jupiter.api.Test;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.web.server.LocalServerPort;

@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT)
class SensitiveDataLogTest {

    @LocalServerPort
    int port;

    @Test
    void nomorRekeningTidakMasukLog() {
        try (LogCapture logs = LogCapture.attachRoot()) {
            var response = new ApiClient(port).post("/api/v1/transfers", transferJson("TRX-70", "10000.00"),
                    "X-Channel", "TELLER");
            assertThat(response.statusCode()).isEqualTo(201);
            await().until(() -> !logs.withMessage("Request selesai").isEmpty()
                    && !logs.withMessage("Bukti transfer dikirim (simulasi)").isEmpty());

            // Periksa pesan, field tambahan, dan MDC dari setiap event.
            assertThat(logs.events())
                    .extracting(event -> event.getFormattedMessage()
                            + event.getKeyValuePairs() + event.getMDCPropertyMap())
                    .noneMatch(text -> text.contains("9010000017") || text.contains("9020000015"));
        }
    }
}
