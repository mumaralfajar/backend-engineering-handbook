package com.example.belajar.latihan2;

import static org.assertj.core.api.Assertions.assertThat;

import java.math.BigDecimal;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;

@SpringBootTest
class TransferFeeCoordinatorTest {

    @Autowired
    private Latihan2Application.TransferFeeCoordinator coordinator;

    @Test
    void primaryDanQualifier_MemilihDuaTarifBerbedaDenganAman() {
        assertThat(coordinator.defaultTransferFee()).isEqualByComparingTo(new BigDecimal("2500.00"));
        assertThat(coordinator.rtgsTransferFee()).isEqualByComparingTo(new BigDecimal("30000.00"));
    }
}
