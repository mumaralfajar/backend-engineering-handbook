package com.example.belajar.latihan2;

import java.math.BigDecimal;
import org.springframework.beans.factory.annotation.Qualifier;
import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;
import org.springframework.context.annotation.Primary;
import org.springframework.stereotype.Component;
import org.springframework.stereotype.Service;

@SpringBootApplication
public class Latihan2Application {

    public static void main(String[] args) {
        SpringApplication.run(Latihan2Application.class, args);
    }

    public interface FeeCalculator {
        BigDecimal fee();
    }

    @Component("bifastFee")
    @Primary
    static class BifastFeeCalculator implements FeeCalculator {
        @Override
        public BigDecimal fee() {
            return new BigDecimal("2500.00");
        }
    }

    @Component("rtgsFee")
    static class RtgsFeeCalculator implements FeeCalculator {
        @Override
        public BigDecimal fee() {
            return new BigDecimal("30000.00");
        }
    }

    @Service
    public static class TransferFeeCoordinator {
        private final FeeCalculator defaultFee;
        private final FeeCalculator rtgsFee;

        public TransferFeeCoordinator(
                FeeCalculator defaultFee,
                @Qualifier("rtgsFee") FeeCalculator rtgsFee) {
            this.defaultFee = defaultFee;
            this.rtgsFee = rtgsFee;
        }

        public BigDecimal defaultTransferFee() {
            return defaultFee.fee();
        }

        public BigDecimal rtgsTransferFee() {
            return rtgsFee.fee();
        }
    }
}
