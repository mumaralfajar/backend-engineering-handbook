package com.example.belajar.auth;

import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import org.springframework.http.MediaType;
import org.springframework.stereotype.Component;
import org.springframework.web.filter.OncePerRequestFilter;

import java.io.IOException;

@Component
public class AuthFilter extends OncePerRequestFilter {
    public static final String ATTR_CLAIMS = "auth.claims";
    private final JwtTokenService tokenService;

    public AuthFilter(JwtTokenService tokenService) {
        this.tokenService = tokenService;
    }

    @Override
    protected void doFilterInternal(HttpServletRequest request, HttpServletResponse response, FilterChain filterChain)
            throws ServletException, IOException {
        String path = request.getRequestURI();
        if ("/api/v1/auth/login".equals(path) || "/api/v1/auth/refresh".equals(path)) {
            filterChain.doFilter(request, response);
            return;
        }

        String header = request.getHeader("Authorization");
        if (header == null || !header.startsWith("Bearer ")) {
            writeUnauthorized(response, "Header Authorization Bearer wajib disertakan.");
            return;
        }

        try {
            JwtTokenService.Claims claims = tokenService.verifyAccessToken(header.substring("Bearer ".length()).trim());
            request.setAttribute(ATTR_CLAIMS, claims);
            filterChain.doFilter(request, response);
        } catch (IllegalArgumentException ex) {
            writeUnauthorized(response, ex.getMessage());
        }
    }

    private void writeUnauthorized(HttpServletResponse response, String detail) throws IOException {
        response.setStatus(HttpServletResponse.SC_UNAUTHORIZED);
        response.setContentType(MediaType.APPLICATION_PROBLEM_JSON_VALUE);
        response.getWriter().write(
                "{\"type\":\"https://bankkenari.test/errors/unauthorized\",\"title\":\"Unauthorized\",\"status\":401,\"detail\":\""
                        + detail.replace("\"", "'") + "\"}"
        );
    }
}
