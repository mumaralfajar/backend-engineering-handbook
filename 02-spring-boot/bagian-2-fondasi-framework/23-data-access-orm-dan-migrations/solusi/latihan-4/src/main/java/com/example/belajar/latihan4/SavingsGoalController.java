// File: solusi/latihan-4/src/main/java/com/example/belajar/latihan4/SavingsGoalController.java
package com.example.belajar.latihan4;

import jakarta.validation.Valid;
import jakarta.validation.constraints.DecimalMax;
import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.Digits;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import java.math.BigDecimal;
import java.net.URI;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping(path = "/api/v1/goals", produces = MediaType.APPLICATION_JSON_VALUE + ";charset=UTF-8")
public class SavingsGoalController {

    private static final String MAX_AMOUNT = "99999999999999999.99";

    private final SavingsGoalService service;

    public SavingsGoalController(SavingsGoalService service) {
        this.service = service;
    }

    // Nomor rekening ikut menjadi path Location; nominal harus pas dengan NUMERIC(19, 2).
    public record CreateGoalRequest(
            @NotNull @Pattern(regexp = "[0-9]{6,20}") String accountNumber,
            @NotNull @DecimalMin("0.00") @DecimalMax(MAX_AMOUNT) @Digits(integer = 17, fraction = 2)
            BigDecimal targetAmount,
            @NotNull @DecimalMin("0.00") @DecimalMax(MAX_AMOUNT) @Digits(integer = 17, fraction = 2)
            BigDecimal dailyAutoDebit) {
    }

    public record UpdateAutoDebitRequest(
            @NotNull @DecimalMin("0.00") @DecimalMax(MAX_AMOUNT) @Digits(integer = 17, fraction = 2)
            BigDecimal dailyAutoDebit) {
    }

    @GetMapping("/{accountNumber}")
    public SavingsGoalResponse get(@PathVariable String accountNumber) {
        return service.getByAccountNumber(accountNumber);
    }

    @PostMapping
    public ResponseEntity<SavingsGoalResponse> create(@Valid @RequestBody CreateGoalRequest req) {
        SavingsGoalResponse created = service.create(req.accountNumber(), req.targetAmount(), req.dailyAutoDebit());
        return ResponseEntity.created(URI.create("/api/v1/goals/" + created.accountNumber())).body(created);
    }

    @PatchMapping("/{accountNumber}/auto-debit")
    public SavingsGoalResponse updateAutoDebit(
            @PathVariable String accountNumber,
            @Valid @RequestBody UpdateAutoDebitRequest req) {
        return service.updateDailyAutoDebit(accountNumber, req.dailyAutoDebit());
    }
}
