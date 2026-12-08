package com.example.belajar.pipeline.latihan2;

import java.math.BigDecimal;
import java.util.Map;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
public class RateController {

    @GetMapping("/api/v1/rates")
    public Map<String, BigDecimal> rates() {
        return Map.of("tabunganRegulerPersen", new BigDecimal("1.50"));
    }
}
