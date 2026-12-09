// File: kode/bank-data/src/main/java/com/example/belajar/bankdata/web/AccountController.java
package com.example.belajar.bankdata.web;

import com.example.belajar.bankdata.repository.EntryView;
import com.example.belajar.bankdata.service.AccountService;
import com.example.belajar.bankdata.service.BankingQueryService;
import com.example.belajar.bankdata.service.DateRange;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.Pattern;
import java.net.URI;
import java.time.LocalDate;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

@RestController
// produces menolak Accept yang umum tidak didukung dengan 406 sebelum method dijalankan.
@RequestMapping(path = "/api/v1", produces = MediaType.APPLICATION_JSON_VALUE + ";charset=UTF-8")
public class AccountController {

    private static final String ACCOUNT_NUMBER = "[0-9]{6,20}";

    private final AccountService accountService;
    private final BankingQueryService queryService;

    public AccountController(AccountService accountService, BankingQueryService queryService) {
        this.accountService = accountService;
        this.queryService = queryService;
    }

    @GetMapping("/accounts/{accountNumber}")
    public AccountResponse getByAccountNumber(@PathVariable @Pattern(regexp = ACCOUNT_NUMBER) String accountNumber) {
        return accountService.getByAccountNumber(accountNumber);
    }

    // Batas atas page dan size mencegah offset raksasa dan halaman tanpa batas.
    @GetMapping("/accounts/{accountNumber}/entries")
    public PageResponse<EntryView> history(
            @PathVariable @Pattern(regexp = ACCOUNT_NUMBER) String accountNumber,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate from,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate to,
            @RequestParam(defaultValue = "0") @Min(0) @Max(10000) int page,
            @RequestParam(defaultValue = "20") @Min(1) @Max(50) int size) {
        return queryService.accountHistory(accountNumber, new DateRange(from, to), page, size);
    }

    @PostMapping("/accounts")
    public ResponseEntity<AccountResponse> openAccount(@Valid @RequestBody CreateAccountRequest request) {
        AccountResponse created = accountService.openAccount(request);
        URI location = URI.create("/api/v1/accounts/" + created.accountNumber());
        return ResponseEntity.created(location).body(created);
    }

    @PatchMapping("/accounts/{accountNumber}/daily-limit")
    public AccountResponse updateDailyLimit(
            @PathVariable @Pattern(regexp = ACCOUNT_NUMBER) String accountNumber,
            @Valid @RequestBody UpdateDailyLimitRequest request) {
        return accountService.updateDailyLimit(accountNumber, request.dailyTransferLimit());
    }
}
