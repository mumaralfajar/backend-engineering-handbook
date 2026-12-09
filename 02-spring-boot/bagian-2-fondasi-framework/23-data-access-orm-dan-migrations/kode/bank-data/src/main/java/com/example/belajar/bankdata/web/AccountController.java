// File: kode/bank-data/src/main/java/com/example/belajar/bankdata/web/AccountController.java
package com.example.belajar.bankdata.web;

import com.example.belajar.bankdata.repository.AccountSummaryView;
import com.example.belajar.bankdata.service.AccountService;
import jakarta.validation.Valid;
import java.net.URI;
import java.util.List;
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
// produces menolak Accept yang umum tidak didukung (XML, charset selain UTF-8) dengan 406 sebelum method dijalankan.
@RequestMapping(path = "/api/v1", produces = MediaType.APPLICATION_JSON_VALUE + ";charset=UTF-8")
public class AccountController {

    private final AccountService accountService;

    public AccountController(AccountService accountService) {
        this.accountService = accountService;
    }

    @GetMapping("/accounts/{accountNumber}")
    public AccountResponse getByAccountNumber(@PathVariable String accountNumber) {
        return accountService.getByAccountNumber(accountNumber);
    }

    // Belum dibatasi: tambahkan pagination (modul 20) sebelum dipakai di production.
    @GetMapping("/branches/{branchId}/accounts")
    public List<AccountSummaryView> listActiveByBranch(@PathVariable Long branchId) {
        return accountService.listActiveByBranch(branchId);
    }

    @PostMapping("/accounts")
    public ResponseEntity<AccountResponse> openAccount(@Valid @RequestBody CreateAccountRequest request) {
        AccountResponse created = accountService.openAccount(request);
        URI location = URI.create("/api/v1/accounts/" + created.accountNumber());
        return ResponseEntity.created(location).body(created);
    }

    @PatchMapping("/accounts/{accountNumber}/daily-limit")
    public AccountResponse updateDailyLimit(
            @PathVariable String accountNumber,
            @Valid @RequestBody UpdateDailyLimitRequest request) {
        return accountService.updateDailyLimit(accountNumber, request.dailyTransferLimit());
    }
}
