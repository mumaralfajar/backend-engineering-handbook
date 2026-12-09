// File: kode/bank-data/src/main/java/com/example/belajar/bankdata/service/BranchNotFoundException.java
package com.example.belajar.bankdata.service;

public class BranchNotFoundException extends RuntimeException {

    public BranchNotFoundException(long branchId) {
        super("Cabang dengan id " + branchId + " tidak ditemukan.");
    }
}
