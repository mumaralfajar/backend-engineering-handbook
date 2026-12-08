package com.example.belajar.latihan1;

import jakarta.validation.Valid;
import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.Digits;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import java.math.BigDecimal;
import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RestController;

@SpringBootApplication
@RestController
public class DepositValidationApp {

    public static void main(String[] args) {
        SpringApplication.run(DepositValidationApp.class, args);
    }

    public record DepositRequest(
            @NotBlank @Pattern(regexp = "^DEP-\\d{4}$") String slipCode,
            @NotNull @DecimalMin("10000.00") @Digits(integer = 14, fraction = 2) BigDecimal amountIdr) {}

    @PostMapping("/deposits")
    public ResponseEntity<DepositRequest> createDeposit(@Valid @RequestBody DepositRequest request) {
        return ResponseEntity.status(201).body(request);
    }
}
