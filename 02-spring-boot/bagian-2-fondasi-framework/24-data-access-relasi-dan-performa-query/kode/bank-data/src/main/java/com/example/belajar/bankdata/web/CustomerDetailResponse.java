// File: kode/bank-data/src/main/java/com/example/belajar/bankdata/web/CustomerDetailResponse.java
package com.example.belajar.bankdata.web;

import com.example.belajar.bankdata.domain.AccountStatus;
import com.example.belajar.bankdata.domain.ContactType;
import com.example.belajar.bankdata.domain.Customer;
import com.example.belajar.bankdata.domain.CustomerKycStatus;
import java.math.BigDecimal;
import java.util.List;

// NIK sengaja tidak ikut: response hanya membawa yang dibutuhkan pemanggil.
public record CustomerDetailResponse(
        String cifNumber,
        String fullName,
        CustomerKycStatus kycStatus,
        List<AccountItem> accounts,
        List<ContactItem> contacts) {

    public record AccountItem(String accountNumber, AccountStatus status, BigDecimal balance) {
    }

    public record ContactItem(ContactType type, String value) {
    }

    public static CustomerDetailResponse from(Customer customer) {
        return new CustomerDetailResponse(
                customer.getCifNumber(),
                customer.getFullName(),
                customer.getKycStatus(),
                customer.getAccounts().stream()
                        .map(a -> new AccountItem(a.getAccountNumber(), a.getStatus(), a.getBalance()))
                        .toList(),
                customer.getContacts().stream()
                        .map(c -> new ContactItem(c.getType(), c.getValue()))
                        .toList());
    }
}
