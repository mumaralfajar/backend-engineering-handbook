// File: kode/bank-data/src/test/java/com/example/belajar/bankdata/LazyProbeController.java
package com.example.belajar.bankdata;

import com.example.belajar.bankdata.repository.AccountRepository;
import org.springframework.boot.test.context.TestComponent;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RestController;

// SENGAJA SALAH, hanya untuk test: menyentuh relasi lazy di controller, di luar transaksi.
@TestComponent
@RestController
class LazyProbeController {

    private final AccountRepository accounts;

    LazyProbeController(AccountRepository accounts) {
        this.accounts = accounts;
    }

    @GetMapping("/probe/{accountNumber}")
    String owner(@PathVariable String accountNumber) {
        return accounts.findByAccountNumber(accountNumber).orElseThrow().getCustomer().getFullName();
    }
}
