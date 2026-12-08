package com.example.belajar.latihan3;

import java.math.BigDecimal;
import org.springframework.boot.autoconfigure.SpringBootApplication;
import org.springframework.boot.context.properties.ConfigurationProperties;
import org.springframework.boot.context.properties.ConfigurationPropertiesScan;

@SpringBootApplication
@ConfigurationPropertiesScan
public class ProfileApp {
}

@ConfigurationProperties(prefix = "bank.profiledemo")
record ProfileDemoProperties(String modeName, int timeoutMs, BigDecimal rateIdr) {
}
