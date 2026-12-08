package com.example.belajar.latihan2.banner;

import org.springframework.boot.autoconfigure.AutoConfiguration;
import org.springframework.boot.autoconfigure.condition.ConditionalOnMissingBean;
import org.springframework.context.annotation.Bean;

@AutoConfiguration
public class BankBannerAutoConfiguration {

    @Bean
    @ConditionalOnMissingBean(BankBannerProvider.class)
    BankBannerProvider defaultBannerProvider() {
        return () -> "BANK-KENARI-DEFAULT";
    }
}
