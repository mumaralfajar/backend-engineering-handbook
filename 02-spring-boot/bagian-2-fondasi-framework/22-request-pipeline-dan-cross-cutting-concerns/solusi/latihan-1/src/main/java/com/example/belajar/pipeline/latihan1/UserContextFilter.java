package com.example.belajar.pipeline.latihan1;

import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import java.io.IOException;
import java.util.regex.Pattern;
import org.slf4j.MDC;
import org.springframework.web.filter.OncePerRequestFilter;

/** Identitas sementara M1 dari header X-User-Id untuk keperluan log, bukan autentikasi. */
public class UserContextFilter extends OncePerRequestFilter {

    private static final Pattern ALLOWED = Pattern.compile("[A-Za-z0-9-]{1,32}");

    @Override
    protected void doFilterInternal(
            HttpServletRequest request,
            HttpServletResponse response,
            FilterChain filterChain) throws ServletException, IOException {

        // TODO M2: ganti dengan klaim sub dari JWT.
        String userId = request.getHeader("X-User-Id");
        if (userId == null || !ALLOWED.matcher(userId).matches()) {
            filterChain.doFilter(request, response);
            return;
        }
        // putCloseable membuang key saat blok selesai, termasuk ketika ada exception.
        try (var ignored = MDC.putCloseable("userId", userId)) {
            filterChain.doFilter(request, response);
        }
    }
}
