package com.example.belajar.pipeline;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import com.example.belajar.pipeline.logging.AccessLogFilter;
import com.example.belajar.pipeline.logging.CorrelationId;
import com.example.belajar.pipeline.logging.CorrelationIdFilter;
import jakarta.servlet.FilterChain;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import org.slf4j.MDC;
import org.springframework.mock.web.MockHttpServletRequest;
import org.springframework.mock.web.MockHttpServletResponse;
import tools.jackson.databind.json.JsonMapper;

/** Unit test filter tanpa server, untuk jalur yang sulit dipicu lewat HTTP. */
class LoggingFilterTest {

    private final CorrelationIdFilter correlationId = new CorrelationIdFilter(JsonMapper.builder().build());
    private final MockHttpServletRequest request = new MockHttpServletRequest("GET", "/api/v1/contoh");
    private final MockHttpServletResponse response = new MockHttpServletResponse();

    @ParameterizedTest
    @ValueSource(strings = {"abc def", "abc\"def", "abc{1}", ""})
    void nilaiPendekBerkarakterTerlarangDiganti(String headerValue) {
        String resolved = CorrelationId.resolve(headerValue);

        assertThat(resolved).isNotEqualTo(headerValue);
        assertThat(UUID.fromString(resolved)).isNotNull();
    }

    @Test
    void mdcDibuangSetelahChainSelesai() throws Exception {
        request.addHeader(CorrelationId.HEADER, "unit-0001");
        String[] inside = new String[1];

        correlationId.doFilter(request, response, (req, res) -> inside[0] = MDC.get("correlationId"));

        assertThat(inside[0]).isEqualTo("unit-0001");
        assertThat(MDC.get("correlationId")).isNull();
    }

    @Test
    void responseYangSudahCommittedDilemparUlangDanMdcTetapDibuang() {
        FilterChain chain = (req, res) -> {
            res.flushBuffer();
            throw new IllegalStateException("gagal di tengah jalan");
        };

        assertThatThrownBy(() -> correlationId.doFilter(request, response, chain))
                .isInstanceOf(IllegalStateException.class);
        assertThat(MDC.get("correlationId")).isNull();
    }

    @Test
    void accessLogMencatat500SaatChainMelempar() {
        FilterChain chain = (req, res) -> {
            throw new IllegalStateException("rusak");
        };

        try (LogCapture logs = LogCapture.attach()) {
            assertThatThrownBy(() -> new AccessLogFilter().doFilter(request, response, chain))
                    .isInstanceOf(IllegalStateException.class);

            var access = logs.withMessage("Request selesai").getFirst();
            assertThat(LogCapture.keyValue(access, "status")).isEqualTo("500");
        }
    }
}
