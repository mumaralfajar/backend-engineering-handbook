package com.example.belajar.latihan3;

import static org.assertj.core.api.Assertions.assertThat;

import java.math.BigDecimal;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.test.context.ActiveProfiles;

@SpringBootTest(properties = "bank.profiledemo.timeout-ms=750")
@ActiveProfiles("staging")
class ProfileAppTest {

    @Autowired
    private ProfileDemoProperties props;

    @Test
    void activeProfileDanPropertyTest_MengalahkanNilaiBaseYaml() {
        assertThat(props.modeName()).isEqualTo("staging-partner");
        assertThat(props.rateIdr()).isEqualByComparingTo(new BigDecimal("2500.00"));
        assertThat(props.timeoutMs()).isEqualTo(750);
    }
}
