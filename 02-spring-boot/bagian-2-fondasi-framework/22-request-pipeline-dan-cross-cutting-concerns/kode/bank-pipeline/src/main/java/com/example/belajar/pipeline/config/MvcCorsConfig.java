package com.example.belajar.pipeline.config;

import org.springframework.context.annotation.Configuration;
import org.springframework.context.annotation.Profile;
import org.springframework.web.servlet.config.annotation.CorsRegistry;
import org.springframework.web.servlet.config.annotation.WebMvcConfigurer;

/** Pembanding: CORS di Spring MVC. Aktif hanya dengan profile cors-mvc. */
@Configuration(proxyBeanMethods = false)
@Profile("cors-mvc")
public class MvcCorsConfig implements WebMvcConfigurer {

    private final CorsProperties properties;

    public MvcCorsConfig(CorsProperties properties) {
        this.properties = properties;
    }

    @Override
    public void addCorsMappings(CorsRegistry registry) {
        registry.addMapping("/api/**")
                .allowedOrigins(properties.allowedOrigins().toArray(String[]::new))
                .allowedMethods("GET", "POST")
                .allowedHeaders("Content-Type", "X-Channel", "X-Correlation-Id")
                .exposedHeaders("Location", "X-Correlation-Id");
    }
}
