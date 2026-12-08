package com.example.belajar.latihan3;

import static org.assertj.core.api.Assertions.assertThat;

import org.junit.jupiter.api.Test;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.web.server.LocalServerPort;
import org.springframework.web.client.RestClient;

@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT)
class TomcatVirtualThreadsTest {

    @LocalServerPort
    private int port;

    @Test
    void contextPathDanVirtualThread_AktifPadaEmbeddedTomcat() {
        var client = RestClient.create("http://localhost:" + port + "/core");
        var info = client.get()
                .uri("/api/v1/runtime-info")
                .retrieve()
                .body(Latihan3Application.RuntimeInfo.class);

        assertThat(info).isNotNull();
        assertThat(info.virtualThread()).isTrue();
    }
}
