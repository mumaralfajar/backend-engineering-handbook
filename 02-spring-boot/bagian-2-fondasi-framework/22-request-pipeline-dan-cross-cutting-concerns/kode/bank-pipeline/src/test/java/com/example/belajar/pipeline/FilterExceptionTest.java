package com.example.belajar.pipeline;

import static com.example.belajar.pipeline.ApiClient.transferJson;
import static org.assertj.core.api.Assertions.assertThat;
import static org.awaitility.Awaitility.await;

import ch.qos.logback.classic.Level;
import ch.qos.logback.classic.spi.ILoggingEvent;
import jakarta.servlet.Filter;
import jakarta.servlet.http.HttpServletRequest;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.context.TestConfiguration;
import org.springframework.boot.test.web.server.LocalServerPort;
import org.springframework.boot.web.servlet.FilterRegistrationBean;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Import;

@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT)
@Import(FilterExceptionTest.BrokenFilterConfig.class)
class FilterExceptionTest {

    @TestConfiguration(proxyBeanMethods = false)
    static class BrokenFilterConfig {

        // Tanpa order, filter ini berada di bagian paling dalam rantai.
        @Bean
        FilterRegistrationBean<Filter> brokenFilter() {
            Filter filter = (request, response, chain) -> {
                // Dua variasi: response sudah disentuh, tetapi belum committed, saat exception muncul.
                String mode = ((HttpServletRequest) request).getHeader("X-Mode-Rusak");
                if ("writer".equals(mode)) {
                    response.getWriter().write("sebagian");
                } else if ("content-length".equals(mode)) {
                    response.setContentLength(5);
                }
                throw new IllegalStateException("filter rusak");
            };
            return new FilterRegistrationBean<>(filter);
        }
    }

    @LocalServerPort
    int port;

    @ParameterizedTest
    @ValueSource(strings = {"langsung", "writer", "content-length"})
    void exceptionDariFilterTetapBercorrelationId(String mode) {
        try (LogCapture logs = LogCapture.attachRoot()) {
            var response = new ApiClient(port).post("/api/v1/transfers", transferJson("TRX-60", "10000.00"),
                    "X-Channel", "TELLER", "X-Correlation-Id", "boom-0001", "X-Mode-Rusak", mode,
                    "Origin", "https://teller.bankkenari.test");

            assertThat(response.statusCode()).isEqualTo(500);
            assertThat(response.headers().firstValue("Content-Type").orElseThrow())
                    .startsWith("application/problem+json");
            assertThat(response.body()).contains("\"correlationId\":\"boom-0001\"")
                    .doesNotContain("filter rusak", "sebagian")
                    .endsWith("}");
            // Header yang dipasang sebelum exception harus selamat, agar browser teller bisa membacanya.
            assertThat(response.headers().firstValue("X-Correlation-Id")).contains("boom-0001");
            assertThat(response.headers().firstValue("Access-Control-Allow-Origin"))
                    .contains("https://teller.bankkenari.test");
            assertThat(response.headers().firstValue("Access-Control-Expose-Headers").orElseThrow())
                    .contains("X-Correlation-Id");

            await().until(() -> !logs.withMessage("Request selesai").isEmpty());
            // Satu baris ERROR saja, dari filter kita, dan membawa ID.
            assertThat(logs.events())
                    .filteredOn(event -> event.getLevel() == Level.ERROR)
                    .singleElement()
                    .extracting(event -> event.getMDCPropertyMap().get("correlationId"))
                    .isEqualTo("boom-0001");
            ILoggingEvent access = logs.withMessage("Request selesai").getFirst();
            assertThat(LogCapture.keyValue(access, "status")).isEqualTo("500");
        }
    }
}
