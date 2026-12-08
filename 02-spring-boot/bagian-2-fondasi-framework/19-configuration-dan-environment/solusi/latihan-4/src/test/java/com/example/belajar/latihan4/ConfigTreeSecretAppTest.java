package com.example.belajar.latihan4;

import static org.assertj.core.api.Assertions.assertThat;

import java.nio.file.Files;
import java.nio.file.Path;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;
import org.springframework.boot.WebApplicationType;
import org.springframework.boot.builder.SpringApplicationBuilder;
import org.springframework.context.ConfigurableApplicationContext;

class ConfigTreeSecretAppTest {

    @Test
    void configTree_MembacaRahasiaDariDirektoriMount(@TempDir Path tempDir) throws Exception {
        Path secretDir = tempDir.resolve("bank").resolve("settlement");
        Files.createDirectories(secretDir);
        Files.writeString(secretDir.resolve("api-key"), "k8s-secret-volume-token");
        Files.writeString(secretDir.resolve("signing-key"), "vault-rotated-key-42\n");

        String normalizedTreePath = tempDir.toAbsolutePath().toString().replace("\\", "/") + "/";

        try (ConfigurableApplicationContext ctx = new SpringApplicationBuilder(ConfigTreeSecretApp.class)
                .web(WebApplicationType.NONE)
                .properties("spring.config.import=configtree:" + normalizedTreePath)
                .run()) {
            SettlementSecretProps props = ctx.getBean(SettlementSecretProps.class);
            assertThat(props.apiKey()).isEqualTo("k8s-secret-volume-token");
            assertThat(props.signingKey()).isEqualTo("vault-rotated-key-42");
        }
    }
}
