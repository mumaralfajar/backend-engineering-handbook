package com.example.belajar.pipeline;

import static com.example.belajar.pipeline.ApiClient.transferJson;
import static org.assertj.core.api.Assertions.assertThat;

import org.junit.jupiter.api.Test;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.web.server.LocalServerPort;

@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT)
class CorsFilterTest {

    private static final String ALLOWED = "https://teller.bankkenari.test";

    @LocalServerPort
    int port;

    @Test
    void preflightDijawabTanpaHeaderKanal() {
        var response = new ApiClient(port).preflight("/api/v1/transfers", ALLOWED, "content-type,x-channel");

        assertThat(response.statusCode()).isEqualTo(200);
        assertThat(response.headers().firstValue("Access-Control-Allow-Origin")).contains(ALLOWED);
        assertThat(response.headers().firstValue("Access-Control-Allow-Methods")).contains("GET,POST");
        assertThat(response.headers().firstValue("Access-Control-Max-Age")).contains("1800");
        // Filter correlation ID berada di depan CorsFilter, jadi preflight pun punya ID.
        assertThat(response.headers().firstValue("X-Correlation-Id")).isPresent();
    }

    @Test
    void originLainDitolak() {
        var response = new ApiClient(port)
                .preflight("/api/v1/transfers", "https://lain.example.com", "content-type");

        assertThat(response.statusCode()).isEqualTo(403);
        assertThat(response.headers().firstValue("Access-Control-Allow-Origin")).isEmpty();
    }

    @Test
    void penolakanDariFilterBerikutnyaTetapBerheaderCors() {
        var response = new ApiClient(port).post("/api/v1/transfers", transferJson("TRX-20", "10000.00"),
                "Origin", ALLOWED);

        assertThat(response.statusCode()).isEqualTo(400);
        assertThat(response.headers().firstValue("Access-Control-Allow-Origin")).contains(ALLOWED);
        assertThat(response.headers().firstValue("Access-Control-Expose-Headers"))
                .contains("Location, X-Correlation-Id");
    }

    @Test
    void tanpaHeaderOriginCorsTidakIkutCampur() {
        // curl atau service lain tidak mengirim Origin: CORS bukan pengaman API.
        var response = new ApiClient(port).post("/api/v1/transfers", transferJson("TRX-21", "10000.00"),
                "X-Channel", "TELLER");

        assertThat(response.statusCode()).isEqualTo(201);
        assertThat(response.headers().firstValue("Access-Control-Allow-Origin")).isEmpty();
    }
}
