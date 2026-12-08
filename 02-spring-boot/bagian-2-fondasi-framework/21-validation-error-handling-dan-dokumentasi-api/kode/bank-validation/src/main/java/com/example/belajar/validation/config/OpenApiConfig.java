// File: bank-validation/src/main/java/com/example/belajar/validation/config/OpenApiConfig.java
package com.example.belajar.validation.config;

import io.swagger.v3.oas.models.OpenAPI;
import io.swagger.v3.oas.models.info.Info;
import java.time.Clock;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

@Configuration
public class OpenApiConfig {

    @Bean
    public Clock systemClock() {
        return Clock.systemUTC();
    }

    @Bean
    public OpenAPI bankKenariOpenApi() {
        return new OpenAPI()
                .info(new Info()
                        .title("PT Bank Kenari Contoh — Transfer & Account Validation API")
                        .version("v1")
                        .description("API transfer antar rekening Bank Kenari dengan Jakarta Bean Validation, ProblemDetail RFC 9457, dan springdoc-openapi 3."));
    }
}
