package com.example.belajar.pipeline.web;

import com.example.belajar.pipeline.config.FilterOrder;
import com.example.belajar.pipeline.logging.CorrelationId;
import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import java.io.IOException;
import java.util.LinkedHashMap;
import java.util.Map;
import java.util.Set;
import org.slf4j.MDC;
import org.springframework.core.annotation.Order;
import org.springframework.http.MediaType;
import org.springframework.stereotype.Component;
import org.springframework.web.cors.CorsUtils;
import org.springframework.web.filter.OncePerRequestFilter;
import tools.jackson.databind.json.JsonMapper;

/** Menolak request API tanpa kanal yang dikenal. Ini kontrak API, bukan autentikasi. */
@Component
@Order(FilterOrder.CHANNEL_HEADER)
public class ChannelHeaderFilter extends OncePerRequestFilter {

    public static final String HEADER = "X-Channel";
    private static final Set<String> CHANNELS = Set.of("TELLER", "MOBILE");

    private final JsonMapper jsonMapper;

    public ChannelHeaderFilter(JsonMapper jsonMapper) {
        this.jsonMapper = jsonMapper;
    }

    @Override
    protected boolean shouldNotFilter(HttpServletRequest request) {
        // Preflight tidak membawa header buatan aplikasi, jadi jangan diperiksa.
        // getServletPath() sudah di-decode dan dinormalisasi container, getRequestURI() belum.
        return CorsUtils.isPreFlightRequest(request)
                || !request.getServletPath().startsWith("/api/");
    }

    @Override
    protected void doFilterInternal(
            HttpServletRequest request,
            HttpServletResponse response,
            FilterChain filterChain) throws ServletException, IOException {

        String channel = request.getHeader(HEADER);
        // Set.of menolak contains(null), jadi null diperiksa lebih dulu.
        if (channel == null || !CHANNELS.contains(channel)) {
            reject(response);
            return; // short-circuit: DispatcherServlet tidak pernah dipanggil
        }
        filterChain.doFilter(request, response);
    }

    // @RestControllerAdvice tidak menjangkau filter, jadi response ditulis sendiri.
    private void reject(HttpServletResponse response) throws IOException {
        response.setStatus(HttpServletResponse.SC_BAD_REQUEST);
        response.setContentType(MediaType.APPLICATION_PROBLEM_JSON_VALUE);
        Map<String, Object> body = new LinkedHashMap<>();
        body.put("title", "Kanal tidak dikenal");
        body.put("status", 400);
        body.put("detail", "Header X-Channel wajib berisi TELLER atau MOBILE.");
        String correlationId = MDC.get(CorrelationId.MDC_KEY);
        if (correlationId != null) {
            body.put(CorrelationId.MDC_KEY, correlationId);
        }
        jsonMapper.writeValue(response.getOutputStream(), body);
    }
}
