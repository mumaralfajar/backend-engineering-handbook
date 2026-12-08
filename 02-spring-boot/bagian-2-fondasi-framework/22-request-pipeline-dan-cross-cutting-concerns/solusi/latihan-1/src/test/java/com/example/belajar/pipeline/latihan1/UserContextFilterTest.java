package com.example.belajar.pipeline.latihan1;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import jakarta.servlet.FilterChain;
import java.util.concurrent.atomic.AtomicReference;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.Test;
import org.slf4j.MDC;
import org.springframework.mock.web.MockHttpServletRequest;
import org.springframework.mock.web.MockHttpServletResponse;

class UserContextFilterTest {

    private final UserContextFilter filter = new UserContextFilter();

    @AfterEach
    void bersihkanMdc() {
        MDC.clear();
    }

    private static MockHttpServletRequest request(String userId) {
        var request = new MockHttpServletRequest("GET", "/api/v1/accounts");
        request.addHeader("X-User-Id", userId);
        return request;
    }

    @Test
    void userIdAdaSelamaRequestLaluDibuangTanpaMenghapusCorrelationId() throws Exception {
        MDC.put("correlationId", "req-1");
        var seen = new AtomicReference<String>();
        FilterChain chain = (_, _) -> seen.set(MDC.get("userId"));

        filter.doFilter(request("teller-001"), new MockHttpServletResponse(), chain);

        assertThat(seen.get()).isEqualTo("teller-001");
        assertThat(MDC.get("userId")).isNull();
        assertThat(MDC.get("correlationId")).isEqualTo("req-1");
    }

    @Test
    void tetapDibuangSaatChainMelemparException() {
        FilterChain chain = (_, _) -> {
            throw new IllegalStateException("gagal");
        };

        assertThatThrownBy(() -> filter.doFilter(request("teller-002"), new MockHttpServletResponse(), chain))
                .isInstanceOf(IllegalStateException.class);
        assertThat(MDC.get("userId")).isNull();
    }

    @Test
    void nilaiYangTidakSahDiabaikan() throws Exception {
        var seen = new AtomicReference<>("belum diisi");
        FilterChain chain = (_, _) -> seen.set(MDC.get("userId"));

        filter.doFilter(request("a b; DROP"), new MockHttpServletResponse(), chain);

        assertThat(seen.get()).isNull();
    }
}
