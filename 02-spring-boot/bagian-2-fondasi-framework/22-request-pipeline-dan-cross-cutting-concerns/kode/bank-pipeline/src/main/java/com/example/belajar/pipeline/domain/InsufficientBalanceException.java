package com.example.belajar.pipeline.domain;

public class InsufficientBalanceException extends RuntimeException {

    public InsufficientBalanceException() {
        super("Saldo rekening asal tidak mencukupi.");
    }
}
