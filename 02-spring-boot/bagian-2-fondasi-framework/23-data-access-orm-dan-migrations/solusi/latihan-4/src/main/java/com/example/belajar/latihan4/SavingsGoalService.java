// File: solusi/latihan-4/src/main/java/com/example/belajar/latihan4/SavingsGoalService.java
package com.example.belajar.latihan4;

import java.math.BigDecimal;
import java.sql.SQLException;
import java.time.Clock;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

@Service
public class SavingsGoalService {

    private final SavingsGoalRepository repository;
    private final Clock clock;

    public SavingsGoalService(SavingsGoalRepository repository, Clock clock) {
        this.repository = repository;
        this.clock = clock;
    }

    @Transactional(readOnly = true)
    public SavingsGoalResponse getByAccountNumber(String accountNumber) {
        return repository.findByAccountNumber(accountNumber)
                .map(SavingsGoalResponse::from)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Goal tidak ditemukan."));
    }

    @Transactional
    public SavingsGoalResponse create(String accountNumber, BigDecimal targetAmount, BigDecimal dailyAutoDebit) {
        try {
            SavingsGoal goal = new SavingsGoal(accountNumber, targetAmount, dailyAutoDebit, clock.instant());
            return SavingsGoalResponse.from(repository.saveAndFlush(goal));
        } catch (DataIntegrityViolationException ex) {
            if (isUniqueViolation(ex)) {
                throw new ResponseStatusException(HttpStatus.CONFLICT, "Nomor rekening sudah memiliki goal.");
            }
            throw ex;
        }
    }

    @Transactional
    public SavingsGoalResponse updateDailyAutoDebit(String accountNumber, BigDecimal newAmount) {
        SavingsGoal goal = repository.findByAccountNumber(accountNumber)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Goal tidak ditemukan."));
        goal.updateDailyAutoDebit(newAmount, clock.instant());
        return SavingsGoalResponse.from(goal);
    }

    private static boolean isUniqueViolation(Throwable err) {
        Throwable cur = err;
        for (int depth = 0; cur != null && depth < 10; depth++, cur = cur.getCause()) {
            if (cur instanceof SQLException sqlEx && "23505".equals(sqlEx.getSQLState())) {
                return true;
            }
        }
        return false;
    }
}
