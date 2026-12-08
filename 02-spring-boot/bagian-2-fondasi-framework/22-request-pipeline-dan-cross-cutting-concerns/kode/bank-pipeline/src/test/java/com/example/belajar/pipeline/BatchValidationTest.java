package com.example.belajar.pipeline;

import static com.example.belajar.pipeline.ApiClient.transferJson;
import static org.assertj.core.api.Assertions.assertThat;

import org.junit.jupiter.api.Test;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.web.server.LocalServerPort;

@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT)
class BatchValidationTest {

    @LocalServerPort
    int port;

    @Test
    void elemenNullDitolakSebelumAdaYangDibukukan() {
        try (LogCapture logs = LogCapture.attach()) {
            String body = "{\"items\":[" + transferJson("TRX-70", "10000.00") + ",null]}";

            var response = new ApiClient(port).post("/api/v1/transfers/batch", body, "X-Channel", "TELLER");

            assertThat(response.statusCode()).isEqualTo(400);
            assertThat(logs.withMessage("Transfer dibukukan")).isEmpty();
        }
    }
}
