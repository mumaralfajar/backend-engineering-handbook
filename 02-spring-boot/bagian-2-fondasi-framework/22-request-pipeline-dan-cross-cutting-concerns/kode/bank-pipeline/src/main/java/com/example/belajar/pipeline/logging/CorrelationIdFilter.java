package com.example.belajar.pipeline.logging;

import com.example.belajar.pipeline.config.FilterOrder;
import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.util.Map;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.slf4j.MDC;
import org.springframework.core.annotation.Order;
import org.springframework.http.MediaType;
import org.springframework.stereotype.Component;
import org.springframework.web.filter.OncePerRequestFilter;
import tools.jackson.databind.json.JsonMapper;

@Component
@Order(FilterOrder.CORRELATION_ID)
public class CorrelationIdFilter extends OncePerRequestFilter {

    private static final Logger log = LoggerFactory.getLogger(CorrelationIdFilter.class);

    private final JsonMapper jsonMapper;

    public CorrelationIdFilter(JsonMapper jsonMapper) {
        this.jsonMapper = jsonMapper;
    }

    @Override
    protected void doFilterInternal(
            HttpServletRequest request,
            HttpServletResponse response,
            FilterChain filterChain) throws ServletException, IOException {

        String correlationId = CorrelationId.resolve(request.getHeader(CorrelationId.HEADER));
        // Header dipasang sebelum chain berjalan: setelah response committed sudah terlambat.
        response.setHeader(CorrelationId.HEADER, correlationId);
        MDC.put(CorrelationId.MDC_KEY, correlationId);
        try {
            filterChain.doFilter(request, response);
        } catch (Exception ex) {
            // Dicatat di sini selagi MDC masih terisi; Tomcat baru mencatat setelah finally.
            log.error("Exception lolos dari rantai filter", ex);
            if (response.isCommitted()) {
                throw ex; // response sudah terkirim sebagian, tidak bisa diganti
            }
            writeProblem(response, correlationId);
        } finally {
            // Thread bisa dipakai ulang oleh request lain, jadi nilainya wajib dibuang.
            MDC.remove(CorrelationId.MDC_KEY);
        }
    }

    private void writeProblem(HttpServletResponse response, String correlationId) throws IOException {
        response.resetBuffer(); // header yang sudah dipasang, termasuk CORS, tetap ada
        response.setStatus(HttpServletResponse.SC_INTERNAL_SERVER_ERROR);
        response.setContentType(MediaType.APPLICATION_PROBLEM_JSON_VALUE);
        byte[] body = jsonMapper.writeValueAsBytes(Map.of(
                "title", "Kegagalan server",
                "status", 500,
                "detail", "Terjadi kegagalan di server. Sertakan correlationId saat melapor.",
                "correlationId", correlationId));
        response.setContentLength(body.length); // menimpa nilai lama yang bisa memotong body
        try {
            response.getOutputStream().write(body);
        } catch (IllegalStateException ex) {
            // getWriter() sudah dipakai komponen di dalam rantai; isi body ini hanya ASCII.
            response.getWriter().write(new String(body, StandardCharsets.UTF_8));
        }
    }
}
