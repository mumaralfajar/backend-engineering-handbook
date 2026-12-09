// File: kode/bank-data/src/main/java/com/example/belajar/bankdata/service/DuplicateAccountException.java
package com.example.belajar.bankdata.service;

public class DuplicateAccountException extends RuntimeException {

    public DuplicateAccountException(String accountNumber) {
        super("Nomor rekening " + accountNumber + " sudah terdaftar.");
    }
}
