// File: kode/bank-data/src/main/java/com/example/belajar/bankdata/service/CustomerNotFoundException.java
package com.example.belajar.bankdata.service;

public class CustomerNotFoundException extends RuntimeException {

    public CustomerNotFoundException(String cifNumber) {
        super("Nasabah dengan CIF " + cifNumber + " tidak ditemukan.");
    }
}
