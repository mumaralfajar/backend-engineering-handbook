package com.example.belajar.latihan2;

import static org.assertj.core.api.Assertions.assertThat;

import org.junit.jupiter.api.Test;
import org.springframework.boot.context.properties.bind.validation.BindValidationException;
import org.springframework.boot.test.context.runner.ApplicationContextRunner;

class VaultGuardPropertiesTest {

    private final ApplicationContextRunner runner = new ApplicationContextRunner()
            .withUserConfiguration(Latihan2Config.class);

    @Test
    void invalidProperties_GagalBootstrapDenganBindValidationException() {
        runner.withPropertyValues(
                "bank.vault.routing-code=",
                "bank.vault.min-reserve-idr=500.00",
                "bank.vault.ceiling-reserve-idr=100.00"
        ).run(ctx -> {
            assertThat(ctx).hasFailed();
            assertThat(ctx.getStartupFailure()).hasRootCauseInstanceOf(BindValidationException.class);
        });
    }
}
