package com.example.corebanking;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;

import java.math.BigDecimal;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.web.server.ResponseStatusException;

@SpringBootTest
class CoreBankingM1Test {

    @Autowired private CoreBankingService service;
    @Autowired private CifRepository cifRepo;
    @Autowired private AccountRepository accountRepo;
    @Autowired private JournalRepository journalRepo;
    @Autowired private IdempotencyRepository idempotencyRepo;

    @BeforeEach
    void setup() {
        idempotencyRepo.deleteAll();
        journalRepo.deleteAll();
        accountRepo.deleteAll();
        cifRepo.deleteAll();

        cifRepo.save(new CifEntity("CIF-01", "3171000000000001", "Budi", "VERIFIED"));
        cifRepo.save(new CifEntity("CIF-02", "3171000000000002", "Ani", "PENDING"));
        accountRepo.save(new AccountEntity("9010000017", "CIF-01", "ACTIVE", new BigDecimal("1000000.00")));
        accountRepo.save(new AccountEntity("9010000018", "CIF-01", "ACTIVE", new BigDecimal("100000.00")));
        accountRepo.save(new AccountEntity("9010000019", "CIF-01", "BLOCKED", new BigDecimal("300000.00")));
    }

    @Test
    void kycDanNikDuplikatDitolakSesuaiBr33() {
        assertThrows(ResponseStatusException.class, () ->
            service.createCif("CIF-DUP", "3171000000000001", "Clone", "VERIFIED"));
        assertThrows(ResponseStatusException.class, () ->
            service.openAccount("9010000099", "CIF-02", new BigDecimal("100000.00")));
    }

    @Test
    void setorTarikDanValidasiNominalBr03Br07Br08Br10() {
        var dep = service.deposit("9010000017", new BigDecimal("250000.00"));
        assertEquals(0, new BigDecimal("1250000.00").compareTo(dep.newBalance()));
        assertEquals(250000L, dep.amountIdr());

        assertThrows(ResponseStatusException.class, () ->
            service.deposit("9010000017", new BigDecimal("1000.005")));

        assertThrows(ResponseStatusException.class, () ->
            service.withdraw("9010000018", new BigDecimal("60000.00")));

        assertThrows(ResponseStatusException.class, () ->
            service.withdraw("9010000019", new BigDecimal("10000.00")));
        var blockedDep = service.deposit("9010000019", new BigDecimal("50000.00"));
        assertEquals(0, new BigDecimal("350000.00").compareTo(blockedDep.newBalance()));
    }

    @Test
    void idempotencyDanLimitHarianBr12Br25DanTrialBalanceBr04() {
        var res1 = service.transfer("k-m1-1", "9010000017", "9010000018", new BigDecimal("200000.00"));
        assertEquals("POSTED", res1.status());

        var replay = service.transfer("k-m1-1", "9010000017", "9010000018", new BigDecimal("200000.00"));
        assertEquals(res1.txRef(), replay.txRef());
        assertEquals(1, journalRepo.count());

        assertThrows(ResponseStatusException.class, () ->
            service.transfer("k-m1-1", "9010000017", "9010000018", new BigDecimal("250000.00")));

        var highAcc = accountRepo.findById("9010000017").orElseThrow();
        highAcc.setBalance(new BigDecimal("100000000.00"));
        highAcc.setDailyUsage(new BigDecimal("49000000.00"));
        accountRepo.save(highAcc);

        assertThrows(ResponseStatusException.class, () ->
            service.transfer("k-m1-limit", "9010000017", "9010000018", new BigDecimal("2000000.00")));

        assertEquals(0, BigDecimal.ZERO.compareTo(service.trialBalanceDiff()));
    }
}
