package com.example.belajar.pipeline.latihan4;

import static org.assertj.core.api.Assertions.assertThat;

import com.sun.net.httpserver.HttpServer;
import java.io.IOException;
import java.net.InetSocketAddress;
import java.nio.charset.StandardCharsets;
import java.util.List;
import java.util.concurrent.CopyOnWriteArrayList;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.slf4j.MDC;

class BalanceGatewayTest {

    private final List<String> receivedIds = new CopyOnWriteArrayList<>();
    private HttpServer server;
    private BalanceGateway gateway;

    @BeforeEach
    void startServer() throws IOException {
        // Port 0: sistem operasi memilih port kosong.
        server = HttpServer.create(new InetSocketAddress("localhost", 0), 0);
        server.createContext("/balances/", exchange -> {
            receivedIds.add(String.valueOf(exchange.getRequestHeaders().getFirst("X-Correlation-Id")));
            byte[] body = "100000.00".getBytes(StandardCharsets.UTF_8);
            exchange.sendResponseHeaders(200, body.length);
            try (var out = exchange.getResponseBody()) {
                out.write(body);
            }
        });
        server.start();
        gateway = new BalanceGateway("http://localhost:" + server.getAddress().getPort());
    }

    @AfterEach
    void stopServer() {
        server.stop(0);
        MDC.clear();
    }

    @Test
    void idDiteruskanDariSetiapVirtualThread() throws Exception {
        MDC.put("correlationId", "teller-mks-0007");

        List<String> balances = gateway.fetchAll(List.of("9010000017", "9020000015"));

        assertThat(balances).containsExactly("100000.00", "100000.00");
        assertThat(receivedIds).containsExactly("teller-mks-0007", "teller-mks-0007");
        assertThat(MDC.get("correlationId")).isEqualTo("teller-mks-0007");
    }

    @Test
    void tanpaIdDiMdcHeaderTidakDikirim() throws Exception {
        gateway.fetchAll(List.of("9010000017"));

        assertThat(receivedIds).containsExactly("null");
    }
}
