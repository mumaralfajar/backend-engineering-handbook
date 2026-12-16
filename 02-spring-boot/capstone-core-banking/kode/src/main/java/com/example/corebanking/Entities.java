package com.example.corebanking;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import jakarta.persistence.Version;
import java.math.BigDecimal;
import java.time.Instant;

@Entity
@Table(name = "cif")
class CifEntity {
    @Id
    private String cifId;

    @Column(nullable = false, unique = true)
    private String nik;

    @Column(nullable = false)
    private String fullName;

    @Column(nullable = false)
    private String kycStatus = "PENDING";

    protected CifEntity() {}

    CifEntity(String cifId, String nik, String fullName, String kycStatus) {
        this.cifId = cifId;
        this.nik = nik;
        this.fullName = fullName;
        this.kycStatus = kycStatus;
    }

    String getCifId() { return cifId; }
    String getNik() { return nik; }
    String getFullName() { return fullName; }
    String getKycStatus() { return kycStatus; }
    void setKycStatus(String kycStatus) { this.kycStatus = kycStatus; }
}

@Entity
@Table(name = "accounts")
class AccountEntity {
    @Id
    private String accountNo;

    @Column(nullable = false)
    private String cifId;

    @Column(nullable = false)
    private String status = "ACTIVE";

    @Column(nullable = false, precision = 19, scale = 2)
    private BigDecimal balance;

    @Column(nullable = false, precision = 19, scale = 2)
    private BigDecimal dailyUsage = BigDecimal.ZERO;

    @Version
    private Long version;

    protected AccountEntity() {}

    AccountEntity(String accountNo, String cifId, String status, BigDecimal balance) {
        this.accountNo = accountNo;
        this.cifId = cifId;
        this.status = status;
        this.balance = balance;
    }

    String getAccountNo() { return accountNo; }
    String getCifId() { return cifId; }
    String getStatus() { return status; }
    BigDecimal getBalance() { return balance; }
    BigDecimal getDailyUsage() { return dailyUsage; }
    void setBalance(BigDecimal balance) { this.balance = balance; }
    void setDailyUsage(BigDecimal dailyUsage) { this.dailyUsage = dailyUsage; }
}

@Entity
@Table(name = "journal_entries")
class JournalEntryEntity {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(nullable = false)
    private String txRef;

    @Column(nullable = false)
    private String debitAccount;

    @Column(nullable = false)
    private String creditAccount;

    @Column(nullable = false, precision = 19, scale = 2)
    private BigDecimal amount;

    @Column(nullable = false)
    private Instant postedAt = Instant.now();

    protected JournalEntryEntity() {}

    JournalEntryEntity(String txRef, String debitAccount, String creditAccount, BigDecimal amount) {
        this.txRef = txRef;
        this.debitAccount = debitAccount;
        this.creditAccount = creditAccount;
        this.amount = amount;
    }

    BigDecimal getAmount() { return amount; }
    String getDebitAccount() { return debitAccount; }
    String getCreditAccount() { return creditAccount; }
}

@Entity
@Table(name = "idempotency_records")
class IdempotencyEntity {
    @Id
    private String idempotencyKey;

    @Column(nullable = false)
    private String requestHash;

    @Column(nullable = false)
    private String txRef;

    protected IdempotencyEntity() {}

    IdempotencyEntity(String idempotencyKey, String requestHash, String txRef) {
        this.idempotencyKey = idempotencyKey;
        this.requestHash = requestHash;
        this.txRef = txRef;
    }

    String getRequestHash() { return requestHash; }
    String getTxRef() { return txRef; }
}
