// File: bank-di/src/test/java/com/example/belajar/di/DiBankApplicationTests.java
package com.example.belajar.di;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.example.belajar.di.config.AuditPolicy;
import com.example.belajar.di.config.BankCoreConfig;
import com.example.belajar.di.lifecycle.BankCacheWarmup;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.context.runner.ApplicationContextRunner;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.context.annotation.AnnotationConfigApplicationContext;
import org.springframework.test.web.servlet.MockMvc;

@SpringBootTest
@AutoConfigureMockMvc
class DiBankApplicationTests {

    @Autowired
    private MockMvc mockMvc;

    @Test
    void primaryDanQualifier_MemilihImplementasiSesuaiAnottasi() throws Exception {
        mockMvc.perform(get("/api/v1/di/notify"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.primaryChannel").value("email"))
                .andExpect(jsonPath("$.primaryReceipt").value("[EMAIL KENARI] TRF-990-01 sebesar Rp250000.00"))
                .andExpect(jsonPath("$.secondaryChannel").value("sms"));
    }

    @Test
    void objectProvider_MenghasilkanPrototypeBaruSetiapDipanggil() throws Exception {
        mockMvc.perform(get("/api/v1/di/tickets"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.distinctInstances").value(true));
    }

    @Test
    void defaultProfileDanLifecycle_MemuatSimulatorDanStatusReady() throws Exception {
        mockMvc.perform(get("/api/v1/di/channel"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.channelMode").value("BI-FAST-SIMULATOR"))
                .andExpect(jsonPath("$.auditMode").value("STRICT"))
                .andExpect(jsonPath("$.warmupState").value("READY"));
    }

    @Test
    void conditionalOnProperty_MenggantiPolicySaatModeRelaxed() {
        new ApplicationContextRunner()
                .withUserConfiguration(BankCoreConfig.class)
                .withPropertyValues("bank.audit.mode=relaxed")
                .run(context -> {
                    AuditPolicy policy = context.getBean(AuditPolicy.class);
                    assertThat(policy.mode()).isEqualTo("RELAXED");
                    assertThat(policy.enforceDualControl()).isFalse();
                });
    }

    @Test
    void lifecycleCallbacks_MenjalankanPostConstructDanPreDestroy() {
        AnnotationConfigApplicationContext ctx = new AnnotationConfigApplicationContext(BankCacheWarmup.class);
        BankCacheWarmup bean = ctx.getBean(BankCacheWarmup.class);
        assertThat(bean.getState()).isEqualTo("READY");
        assertThat(bean.getEvents()).containsExactly("POST_CONSTRUCT");

        ctx.close();
        assertThat(bean.getState()).isEqualTo("STOPPED");
        assertThat(bean.getEvents()).containsExactly("POST_CONSTRUCT", "PRE_DESTROY");
    }
}
