// File: bank-config/src/test/java/com/example/belajar/configdemo/BankConfigApplicationTests.java
package com.example.belajar.configdemo;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.example.belajar.configdemo.props.BankGatewayProperties;
import com.example.belajar.configdemo.props.BankTransferProperties;
import java.math.BigDecimal;
import java.util.Map;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.context.properties.EnableConfigurationProperties;
import org.springframework.boot.context.properties.bind.validation.BindValidationException;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.context.runner.ApplicationContextRunner;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.context.annotation.Configuration;
import org.springframework.core.env.SystemEnvironmentPropertySource;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;

@SpringBootTest(classes = BankConfigApplication.class)
@AutoConfigureMockMvc
@ActiveProfiles("dev")
class BankConfigApplicationTests {

    @Autowired
    private MockMvc mockMvc;

    @Configuration
    @EnableConfigurationProperties({BankTransferProperties.class, BankGatewayProperties.class})
    static class PropertiesOnlyTestConfig {
    }

    private final ApplicationContextRunner runner = new ApplicationContextRunner()
            .withUserConfiguration(PropertiesOnlyTestConfig.class);

    @Test
    void devProfile_MengaktifkanOverrideDanMenyembunyikanNilaiSecret() throws Exception {
        String responseBody = mockMvc.perform(get("/api/v1/config/summary"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.activeProfiles[0]").value("dev"))
                .andExpect(jsonPath("$.currency").value("IDR"))
                .andExpect(jsonPath("$.maxDailyLimitIdr").value(50000000.00))
                .andExpect(jsonPath("$.gatewayEndpoint").value("http://localhost:8090/bifast-sim"))
                .andExpect(jsonPath("$.hasApiKey").value(true))
                .andReturn()
                .getResponse()
                .getContentAsString();

        assertThat(responseBody).doesNotContain("dev-local-placeholder-token");
    }

    @Test
    void quoteEndpoint_MenghitungBiayaFlatBigDecimalDenganBatasProfilAktif() throws Exception {
        mockMvc.perform(get("/api/v1/config/quote").param("amountIdr", "500000.00"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.feeIdr").value(2500.00))
                .andExpect(jsonPath("$.totalDebitIdr").value(502500.00));

        mockMvc.perform(get("/api/v1/config/quote").param("amountIdr", "9000.00"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.error").exists());
    }

    @Test
    void relaxedBindingDanValidasiStartup_MemeriksaRentangDanSecretWajib() {
        runner.withInitializer(ctx -> ctx.getEnvironment().getPropertySources().addFirst(
                        new SystemEnvironmentPropertySource(
                                "simulatedOsEnv",
                                Map.of("BANK_TRANSFER_MAX_DAILY_LIMIT_IDR", "750000000.00"))))
                .withPropertyValues(
                        "bank.transfer.currency=IDR",
                        "bank.transfer.minTransferIdr=10000.00",
                        "bank.transfer.fee.flat-idr=2500.00",
                        "bank.gateway.endpoint-url=https://bifast.bankkenari.example",
                        "bank.gateway.timeout-ms=3500",
                        "bank.gateway.api-key=vault-live-token-xyz"
                ).run(ctx -> {
                    assertThat(ctx).hasNotFailed();
                    BankTransferProperties transfer = ctx.getBean(BankTransferProperties.class);
                    assertThat(transfer.maxDailyLimitIdr()).isEqualByComparingTo(new BigDecimal("750000000.00"));
                });

        runner.withPropertyValues(
                "bank.transfer.currency=IDR",
                "bank.transfer.min-transfer-idr=500000.00",
                "bank.transfer.max-daily-limit-idr=150000.00",
                "bank.transfer.fee.flat-idr=2500.00",
                "bank.gateway.endpoint-url=https://bifast.bankkenari.example",
                "bank.gateway.timeout-ms=3500",
                "bank.gateway.api-key="
        ).run(ctx -> {
            assertThat(ctx).hasFailed();
            assertThat(ctx.getStartupFailure()).hasRootCauseInstanceOf(BindValidationException.class);
        });
    }
}
