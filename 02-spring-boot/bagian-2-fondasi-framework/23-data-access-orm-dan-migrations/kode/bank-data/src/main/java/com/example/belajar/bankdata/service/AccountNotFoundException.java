// File: kode/bank-data/src/main/java/com/example/belajar/bankdata/service/AccountNotFoundException.java
package com.example.belajar.bankdata.service;

public class AccountNotFoundException extends RuntimeException {

    public AccountNotFoundException(String accountNumber) {
        super("Rekening dengan nomor " + accountNumber + " tidak ditemukan.");
    }
}
