// File: kode/bank-data/src/main/java/com/example/belajar/bankdata/service/UnknownReferenceException.java
package com.example.belajar.bankdata.service;

public class UnknownReferenceException extends RuntimeException {

    public UnknownReferenceException() {
        super("Nasabah atau cabang yang dirujuk tidak ditemukan.");
    }
}
