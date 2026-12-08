package com.example.belajar.latihan4;

import java.math.BigDecimal;
import org.springframework.boot.autoconfigure.SpringBootApplication;
import org.springframework.context.annotation.Configuration;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.servlet.config.annotation.ApiVersionConfigurer;
import org.springframework.web.servlet.config.annotation.WebMvcConfigurer;

@SpringBootApplication
public class PathVersionApiApp {
}

@Configuration
class PathVersionConfig implements WebMvcConfigurer {
    @Override
    public void configureApiVersioning(ApiVersionConfigurer configurer) {
        configurer
                .usePathSegment(1)
                .addSupportedVersions("1.0", "2.0")
                .setVersionRequired(true);
    }
}

@RestController
@RequestMapping("/api/{version}/rates")
class RatesController {

    record RateV1(BigDecimal depositoAnnualPct) {
    }

    record RateV2(BigDecimal depositoAnnualPct, String tenorLabel, String currency) {
    }

    @GetMapping(version = "1.0")
    RateV1 getV1() {
        return new RateV1(new BigDecimal("4.25"));
    }

    @GetMapping(version = "2.0")
    RateV2 getV2() {
        return new RateV2(new BigDecimal("4.25"), "12 Months", "IDR");
    }
}
