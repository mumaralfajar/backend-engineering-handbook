package com.example.belajar.latihan1;

import static org.assertj.core.api.Assertions.assertThat;

import java.math.BigDecimal;
import java.time.Clock;
import java.time.Instant;
import java.time.ZoneOffset;
import org.junit.jupiter.api.Test;

class BalanceNoticeServiceTest {

    @Test
    void unitTestMurni_BerjalanTanpaSpringContextBerkatConstructorInjection() {
        Clock fixedClock = Clock.fixed(Instant.parse("2026-12-08T10:00:00Z"), ZoneOffset.UTC);
        BalanceNoticeService.ReceiptFormatter fakeFormatter =
                (acct, bal, ts) -> acct + "|Rp" + bal.toPlainString() + "|" + ts;

        var service = new BalanceNoticeService(fakeFormatter, fixedClock);
        String hasil = service.createNotice("9010000017", new BigDecimal("150000.00"));

        assertThat(hasil).isEqualTo("9010000017|Rp150000.00|2026-12-08T10:00:00Z");
    }
}
