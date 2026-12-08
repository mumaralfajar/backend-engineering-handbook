package com.example.belajar.latihan4;

import static org.assertj.core.api.Assertions.assertThat;

import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.springframework.context.annotation.AnnotationConfigApplicationContext;

class PrototypeLifecycleConfigTest {

    @Test
    void objectProviderDanLifecycle_MenghasilkanTokenBaruDanUrutanCallbackUtuh() {
        var ctx = new AnnotationConfigApplicationContext(
                PrototypeLifecycleConfig.class,
                PrototypeLifecycleConfig.AuditSessionToken.class);

        var runner = ctx.getBean(PrototypeLifecycleConfig.AuditJobRunner.class);
        UUID first = runner.nextTokenId();
        UUID second = runner.nextTokenId();

        assertThat(first).isNotEqualTo(second);
        assertThat(runner.lifecycleLog()).containsExactly("INIT");

        ctx.close();
        assertThat(runner.lifecycleLog()).containsExactly("INIT", "DESTROY");
    }
}
