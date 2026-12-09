// File: kode/bank-data/src/main/java/com/example/belajar/bankdata/web/BranchAccountItem.java
package com.example.belajar.bankdata.web;

import com.example.belajar.bankdata.domain.Account;
import com.example.belajar.bankdata.domain.AccountProductType;
import com.example.belajar.bankdata.domain.DigitalService;
import java.math.BigDecimal;
import java.util.List;

public record BranchAccountItem(
        String accountNumber,
        String customerName,
        AccountProductType productType,
        BigDecimal balance,
        List<String> services) {

    public static BranchAccountItem from(Account account) {
        return new BranchAccountItem(
                account.getAccountNumber(),
                account.getCustomer().getFullName(),
                account.getProductType(),
                account.getBalance(),
                account.getServices().stream().map(DigitalService::getCode).sorted().toList());
    }
}
