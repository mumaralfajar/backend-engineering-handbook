package com.example.belajar.pipeline;

import static org.assertj.core.api.Assertions.assertThat;

import com.example.belajar.pipeline.audit.Audited;
import com.example.belajar.pipeline.domain.TransferBatchService;
import com.example.belajar.pipeline.domain.TransferDtos.TransferRequest;
import com.example.belajar.pipeline.domain.TransferService;
import java.math.BigDecimal;
import java.util.List;
import org.junit.jupiter.api.Test;
import org.springframework.aop.support.AopUtils;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.context.TestConfiguration;
import org.springframework.context.annotation.Import;

@SpringBootTest
@Import(AopProxyTest.SelfInvokingService.class)
class AopProxyTest {

    @TestConfiguration
    static class SelfInvokingService {

        public void runAll() {
            this.runOne(); // memanggil object asli, bukan proxy
        }

        @Audited("SELF")
        public void runOne() {
        }
    }

    @Autowired
    TransferService transferService;
    @Autowired
    TransferBatchService batchService;
    @Autowired
    SelfInvokingService selfInvoking;

    @Test
    void bootMemakaiProxyCglib() {
        assertThat(AopUtils.isCglibProxy(transferService)).isTrue();
    }

    @Test
    void selfInvocationMelewatiAspect() {
        try (LogCapture logs = LogCapture.attach()) {
            selfInvoking.runAll();
            assertThat(logs.withMessage("Audit operasi")).isEmpty();

            selfInvoking.runOne();
            assertThat(logs.withMessage("Audit operasi")).hasSize(1);
        }
    }

    @Test
    void batchLewatBeanLainDiauditPerItem() {
        var request = new TransferRequest("TRX-40", "9010000017", "9020000015", new BigDecimal("10000.00"));

        try (LogCapture logs = LogCapture.attach()) {
            batchService.transferAll(List.of(request, request));
            assertThat(logs.withMessage("Audit operasi")).hasSize(2);
        }
    }
}
