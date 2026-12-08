package com.example.belajar.pipeline;

import static com.example.belajar.pipeline.ApiClient.transferJson;
import static org.assertj.core.api.Assertions.assertThat;

import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.web.server.LocalServerPort;

@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT)
class PathBypassTest {

    @LocalServerPort
    int port;

    // Semua ejaan ini dipetakan Spring MVC ke controller yang sama.
    @ParameterizedTest
    @ValueSource(strings = {"/%61pi/v1/transfers", "/api;x=1/v1/transfers"})
    void ejaanPathLainTetapDiperiksaFilterKanal(String path) {
        var response = new ApiClient(port).post(path, transferJson("TRX-50", "10000.00"));

        assertThat(response.statusCode()).isEqualTo(400);
        assertThat(response.body()).contains("Kanal tidak dikenal");
    }
}
