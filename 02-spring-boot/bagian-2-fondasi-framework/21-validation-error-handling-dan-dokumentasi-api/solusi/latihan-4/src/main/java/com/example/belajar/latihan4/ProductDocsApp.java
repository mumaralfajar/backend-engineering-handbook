package com.example.belajar.latihan4;

import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.media.Schema;
import io.swagger.v3.oas.annotations.tags.Tag;
import java.math.BigDecimal;
import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RestController;

@SpringBootApplication
@RestController
@Tag(name = "Produk Tabungan Bank Kenari")
public class ProductDocsApp {

    public static void main(String[] args) {
        SpringApplication.run(ProductDocsApp.class, args);
    }

    public record SavingsProduct(
            @Schema(example = "TAB-KENARI-01") String code,
            @Schema(example = "50000.00") BigDecimal initialDepositIdr) {}

    @GetMapping("/savings/{code}")
    @Operation(summary = "Mengambil informasi setoran awal produk tabungan")
    public SavingsProduct getProduct(@PathVariable String code) {
        return new SavingsProduct(code, new BigDecimal("50000.00"));
    }
}
