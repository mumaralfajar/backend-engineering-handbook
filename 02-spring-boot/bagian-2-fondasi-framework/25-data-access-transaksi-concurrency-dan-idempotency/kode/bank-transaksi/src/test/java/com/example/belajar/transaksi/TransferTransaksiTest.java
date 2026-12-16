package com.example.belajar.transaksi;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;

import java.math.BigDecimal;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.orm.ObjectOptimisticLockingFailureException;
import org.springframework.web.server.ResponseStatusException;

@SpringBootTest
class TransferTransaksiTest {

    @Autowired
    private TransferService transferService;

    @Autowired
    private RekeningRepository rekeningRepo;

    @Autowired
    private IdempotencyRepository idempotencyRepo;

    @BeforeEach
    void setup() {
        idempotencyRepo.deleteAll();
        rekeningRepo.deleteAll();
        rekeningRepo.save(new RekeningEntity("REK-01", new BigDecimal("1000000.00")));
        rekeningRepo.save(new RekeningEntity("REK-02", new BigDecimal("250000.00")));
    }

    @Test
    void transferAtomikDanIdempotencyReplayBerhasil() {
        var req = new TransferService.TransferRequest("REK-01", "REK-02", new BigDecimal("150000.00"));
        var res1 = transferService.transfer("idem-bank-01", req);
        assertEquals("POSTED", res1.status());

        var resReplay = transferService.transfer("idem-bank-01", req);
        assertEquals("REPLAYED", resReplay.status());

        assertEquals(0, new BigDecimal("850000.00").compareTo(rekeningRepo.findById("REK-01").orElseThrow().getSaldo()));
        assertEquals(0, new BigDecimal("400000.00").compareTo(rekeningRepo.findById("REK-02").orElseThrow().getSaldo()));

        var mismatchReq = new TransferService.TransferRequest("REK-01", "REK-02", new BigDecimal("999.00"));
        assertThrows(ResponseStatusException.class, () -> transferService.transfer("idem-bank-01", mismatchReq));
    }

    @Test
    void transferSaldoKurangMelakukanRollback() {
        var req = new TransferService.TransferRequest("REK-02", "REK-01", new BigDecimal("500000.00"));
        assertThrows(ResponseStatusException.class, () -> transferService.transfer("idem-fail", req));
        assertEquals(0, new BigDecimal("250000.00").compareTo(rekeningRepo.findById("REK-02").orElseThrow().getSaldo()));
    }

    @Test
    void optimisticLockingMenolakUpdateVersiUsang() {
        RekeningEntity r1 = rekeningRepo.findById("REK-01").orElseThrow();
        RekeningEntity r2 = rekeningRepo.findById("REK-01").orElseThrow();

        r1.credit(new BigDecimal("10000.00"));
        rekeningRepo.saveAndFlush(r1);

        r2.credit(new BigDecimal("20000.00"));
        assertThrows(ObjectOptimisticLockingFailureException.class, () -> rekeningRepo.saveAndFlush(r2));
    }
}
