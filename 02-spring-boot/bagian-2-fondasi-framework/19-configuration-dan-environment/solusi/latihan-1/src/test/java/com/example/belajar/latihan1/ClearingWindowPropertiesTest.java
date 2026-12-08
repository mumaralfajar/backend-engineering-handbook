package com.example.belajar.latihan1;

import static org.assertj.core.api.Assertions.assertThat;

import java.math.BigDecimal;
import java.util.Map;
import org.junit.jupiter.api.Test;
import org.springframework.boot.test.context.runner.ApplicationContextRunner;
import org.springframework.core.env.SystemEnvironmentPropertySource;

class ClearingWindowPropertiesTest {

    private final ApplicationContextRunner runner = new ApplicationContextRunner()
            .withUserConfiguration(Latihan1Config.class);

    @Test
    void bindingRecordImmutableDanRelaxedBinding_Berhasil() {
        runner.withInitializer(ctx -> ctx.getEnvironment().getPropertySources().addFirst(
                        new SystemEnvironmentPropertySource(
                                "simulatedOsEnv",
                                Map.of("BANK_CLEARING_MAX_BATCH_IDR", "500000000.00"))))
                .withPropertyValues(
                        "bank.clearing.cutoff-wib=16:30",
                        "bank.clearing.autoRetryEnabled=true"
                ).run(ctx -> {
                    ClearingWindowProperties props = ctx.getBean(ClearingWindowProperties.class);
                    assertThat(props.cutoffWib()).isEqualTo("16:30");
                    assertThat(props.maxBatchIdr()).isEqualByComparingTo(new BigDecimal("500000000.00"));
                    assertThat(props.autoRetryEnabled()).isTrue();
                });
    }
}
