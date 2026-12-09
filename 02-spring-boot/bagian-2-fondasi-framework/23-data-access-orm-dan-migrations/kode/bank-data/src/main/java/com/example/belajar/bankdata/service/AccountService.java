// File: kode/bank-data/src/main/java/com/example/belajar/bankdata/service/AccountService.java
package com.example.belajar.bankdata.service;

import com.example.belajar.bankdata.domain.Account;
import com.example.belajar.bankdata.domain.AccountStatus;
import com.example.belajar.bankdata.repository.AccountRepository;
import com.example.belajar.bankdata.repository.AccountSummaryView;
import com.example.belajar.bankdata.web.AccountResponse;
import com.example.belajar.bankdata.web.CreateAccountRequest;
import java.math.BigDecimal;
import java.sql.SQLException;
import java.time.Clock;
import java.util.List;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class AccountService {

    private static final String POSTGRES_UNIQUE_VIOLATION = "23505";
    private static final String POSTGRES_FOREIGN_KEY_VIOLATION = "23503";

    private final AccountRepository accountRepository;
    private final Clock clock;

    public AccountService(AccountRepository accountRepository, Clock clock) {
        this.accountRepository = accountRepository;
        this.clock = clock;
    }

    @Transactional(readOnly = true)
    public AccountResponse getByAccountNumber(String accountNumber) {
        Account account = accountRepository.findByAccountNumber(accountNumber.trim())
                .orElseThrow(() -> new AccountNotFoundException(accountNumber));
        return AccountResponse.from(account);
    }

    @Transactional(readOnly = true)
    public List<AccountSummaryView> listActiveByBranch(Long branchId) {
        return accountRepository.findSummariesByBranchAndStatus(branchId, AccountStatus.ACTIVE);
    }

    @Transactional
    public AccountResponse openAccount(CreateAccountRequest request) {
        Account account = new Account(
                request.accountNumber(),
                request.customerId(),
                request.branchId(),
                request.productType(),
                "IDR",
                request.initialBalance(),
                request.dailyTransferLimit(),
                clock.instant());
        try {
            Account saved = accountRepository.saveAndFlush(account);
            return AccountResponse.from(saved);
        } catch (DataIntegrityViolationException ex) {
            if (hasSqlState(ex, POSTGRES_UNIQUE_VIOLATION)) {
                throw new DuplicateAccountException(request.accountNumber());
            }
            if (hasSqlState(ex, POSTGRES_FOREIGN_KEY_VIOLATION)) {
                throw new UnknownReferenceException();
            }
            throw ex;
        }
    }

    @Transactional
    public AccountResponse updateDailyLimit(String accountNumber, BigDecimal newLimit) {
        Account account = accountRepository.findByAccountNumber(accountNumber.trim())
                .orElseThrow(() -> new AccountNotFoundException(accountNumber));
        // Entity berada dalam persistence context (Managed): dirty checking otomatis mengirim UPDATE saat commit.
        account.updateDailyTransferLimit(newLimit, clock.instant());
        return AccountResponse.from(account);
    }

    private static boolean hasSqlState(Throwable error, String sqlState) {
        Throwable cursor = error;
        for (int depth = 0; cursor != null && depth < 10; depth++) {
            if (cursor instanceof SQLException sqlEx && sqlState.equals(sqlEx.getSQLState())) {
                return true;
            }
            cursor = cursor.getCause();
        }
        return false;
    }
}
