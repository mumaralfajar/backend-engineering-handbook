package com.example.belajar.pipeline.logging;

import com.example.belajar.pipeline.config.FilterOrder;
import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import java.io.IOException;
import java.time.Duration;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.core.annotation.Order;
import org.springframework.stereotype.Component;
import org.springframework.web.filter.OncePerRequestFilter;

@Component
@Order(FilterOrder.ACCESS_LOG)
public class AccessLogFilter extends OncePerRequestFilter {

    private static final Logger log = LoggerFactory.getLogger(AccessLogFilter.class);

    @Override
    protected void doFilterInternal(
            HttpServletRequest request,
            HttpServletResponse response,
            FilterChain filterChain) throws ServletException, IOException {

        // nanoTime untuk mengukur durasi; jam dinding bisa melompat.
        long start = System.nanoTime();
        boolean completed = false;
        log.debug("pipeline: filter masuk");
        try {
            filterChain.doFilter(request, response);
            completed = true;
        } finally {
            log.debug("pipeline: filter keluar");
            // Bila exception lolos sebelum response committed, status response belum diisi container.
            int status = (completed || response.isCommitted()) ? response.getStatus() : 500;
            // Query string sengaja tidak dicatat karena bisa memuat data nasabah.
            log.atInfo()
                    .addKeyValue("httpMethod", request.getMethod())
                    .addKeyValue("path", request.getRequestURI())
                    .addKeyValue("status", status)
                    .addKeyValue("durationMs", Duration.ofNanos(System.nanoTime() - start).toMillis())
                    .log("Request selesai");
        }
    }
}
