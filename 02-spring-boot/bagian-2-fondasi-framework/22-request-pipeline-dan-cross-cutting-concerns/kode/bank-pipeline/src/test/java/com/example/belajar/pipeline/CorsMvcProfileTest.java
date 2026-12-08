package com.example.belajar.pipeline;

import static com.example.belajar.pipeline.ApiClient.transferJson;
import static org.assertj.core.api.Assertions.assertThat;

import org.junit.jupiter.api.Test;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.web.server.LocalServerPort;
import org.springframework.test.context.ActiveProfiles;

@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT)
@ActiveProfiles("cors-mvc")
class CorsMvcProfileTest {

    private static final String ALLOWED = "https://teller.bankkenari.test";

    @LocalServerPort
    int port;

    @Test
    void preflightBerhasilKarenaFilterKanalMelewatkannya() {
        var response = new ApiClient(port).preflight("/api/v1/transfers", ALLOWED, "content-type,x-channel");

        assertThat(response.statusCode()).isEqualTo(200);
        assertThat(response.headers().firstValue("Access-Control-Allow-Origin")).contains(ALLOWED);
    }

    @Test
    void penolakanDariFilterTidakBerheaderCors() {
        var response = new ApiClient(port).post("/api/v1/transfers", transferJson("TRX-30", "10000.00"),
                "Origin", ALLOWED);

        assertThat(response.statusCode()).isEqualTo(400);
        assertThat(response.headers().firstValue("Access-Control-Allow-Origin")).isEmpty();
    }

    @Test
    void responseControllerBerheaderCors() {
        var response = new ApiClient(port).post("/api/v1/transfers", transferJson("TRX-31", "10000.00"),
                "Origin", ALLOWED, "X-Channel", "TELLER");

        assertThat(response.statusCode()).isEqualTo(201);
        assertThat(response.headers().firstValue("Access-Control-Allow-Origin")).contains(ALLOWED);
    }
}
