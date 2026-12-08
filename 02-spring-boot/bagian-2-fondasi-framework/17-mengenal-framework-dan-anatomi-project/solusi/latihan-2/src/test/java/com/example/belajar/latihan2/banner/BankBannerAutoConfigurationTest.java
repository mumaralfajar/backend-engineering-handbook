package com.example.belajar.latihan2.banner;

import static org.assertj.core.api.Assertions.assertThat;

import org.junit.jupiter.api.Test;
import org.springframework.boot.autoconfigure.AutoConfigurations;
import org.springframework.boot.test.context.runner.ApplicationContextRunner;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

class BankBannerAutoConfigurationTest {

    private final ApplicationContextRunner runner = new ApplicationContextRunner()
            .withConfiguration(AutoConfigurations.of(BankBannerAutoConfiguration.class));

    @Test
    void tanpaCustomBean_MemakaiDefaultBanner() {
        runner.run(context -> {
            assertThat(context).hasSingleBean(BankBannerProvider.class);
            assertThat(context.getBean(BankBannerProvider.class).bannerText())
                    .isEqualTo("BANK-KENARI-DEFAULT");
        });
    }

    @Test
    void denganCustomBean_AutoConfigurationMengalah() {
        runner.withUserConfiguration(CustomBannerConfig.class).run(context -> {
            assertThat(context).hasSingleBean(BankBannerProvider.class);
            assertThat(context.getBean(BankBannerProvider.class).bannerText())
                    .isEqualTo("BANK-KENARI-CUSTOM-SYARIAH");
        });
    }

    @Configuration(proxyBeanMethods = false)
    static class CustomBannerConfig {
        @Bean
        BankBannerProvider customBannerProvider() {
            return () -> "BANK-KENARI-CUSTOM-SYARIAH";
        }
    }
}
