// File: bank-validation/src/main/java/com/example/belajar/validation/domain/BankingDomainException.java
package com.example.belajar.validation.domain;

public sealed abstract class BankingDomainException extends RuntimeException
        permits AccountNotFoundException,
                DuplicateReferenceException,
                InsufficientBalanceException {

    private final String errorCode;

    protected BankingDomainException(String errorCode, String message) {
        super(message);
        this.errorCode = errorCode;
    }

    public String getErrorCode() {
        return errorCode;
    }
}

final class AccountNotFoundException extends BankingDomainException {
    AccountNotFoundException(String accountNumber) {
        super(
                "ACCOUNT_NOT_FOUND",
                "Rekening '" + accountNumber + "' tidak terdaftar di Bank Kenari.");
    }
}

final class DuplicateReferenceException extends BankingDomainException {
    DuplicateReferenceException(String referenceId) {
        super(
                "DUPLICATE_REFERENCE",
                "Referensi transfer '" + referenceId + "' sudah pernah diproses.");
    }
}

final class InsufficientBalanceException extends BankingDomainException {
    InsufficientBalanceException(String sourceAccount) {
        super(
                "INSUFFICIENT_BALANCE",
                "Saldo rekening '" + sourceAccount + "' tidak mencukupi untuk nominal transfer ini.");
    }
}
