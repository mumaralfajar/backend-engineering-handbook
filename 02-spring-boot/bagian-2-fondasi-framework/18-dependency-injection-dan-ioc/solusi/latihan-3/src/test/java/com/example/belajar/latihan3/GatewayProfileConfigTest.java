package com.example.belajar.latihan3;

import static org.assertj.core.api.Assertions.assertThat;

import com.example.belajar.latihan3.GatewayProfileConfig.BiFastGateway;
import com.example.belajar.latihan3.GatewayProfileConfig.RetryPolicy;
import org.junit.jupiter.api.Test;
import org.springframework.boot.test.context.runner.ApplicationContextRunner;

class GatewayProfileConfigTest {

    private final ApplicationContextRunner runner = new ApplicationContextRunner()
            .withUserConfiguration(GatewayProfileConfig.class);

    @Test
    void profileDevDanProd_MengaktifkanGatewayYangTepat() {
        runner.withPropertyValues("spring.profiles.active=dev")
                .run(ctx -> assertThat(ctx.getBean(BiFastGateway.class).endpointName())
                        .isEqualTo("http://localhost:8090/bifast-sim"));

        runner.withPropertyValues("spring.profiles.active=prod", "bank.bifast.retry-enabled=false")
                .run(ctx -> {
                    assertThat(ctx.getBean(BiFastGateway.class).endpointName())
                            .isEqualTo("https://bifast.bankkenari.example.com");
                    assertThat(ctx.getBean(RetryPolicy.class).enabled()).isFalse();
                    assertThat(ctx.getBean(RetryPolicy.class).maxAttempts()).isEqualTo(1);
                });
    }
}
