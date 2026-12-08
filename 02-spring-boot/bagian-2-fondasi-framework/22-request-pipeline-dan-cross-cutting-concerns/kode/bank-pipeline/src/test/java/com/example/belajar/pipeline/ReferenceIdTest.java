package com.example.belajar.pipeline;

import static com.example.belajar.pipeline.ApiClient.transferJson;
import static org.assertj.core.api.Assertions.assertThat;

import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.web.server.LocalServerPort;

@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT)
class ReferenceIdTest {

    @LocalServerPort
    int port;

    @ParameterizedTest
    @ValueSource(strings = {"TRX 1", ".", ".."})
    void referenceIdTidakAmanUntukUriDitolakSebelumDibukukan(String referenceId) {
        try (LogCapture logs = LogCapture.attach()) {
            var response = new ApiClient(port).post("/api/v1/transfers", transferJson(referenceId, "10000.00"),
                    "X-Channel", "TELLER");

            assertThat(response.statusCode()).isEqualTo(400);
            assertThat(logs.withMessage("Transfer dibukukan")).isEmpty();
        }
    }
}
