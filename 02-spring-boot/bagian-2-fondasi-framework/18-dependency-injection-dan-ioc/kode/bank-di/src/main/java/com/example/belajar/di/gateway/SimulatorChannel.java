// File: bank-di/src/main/java/com/example/belajar/di/gateway/SimulatorChannel.java
package com.example.belajar.di.gateway;

import org.springframework.context.annotation.Profile;
import org.springframework.stereotype.Component;

@Component
@Profile("!prod")
public class SimulatorChannel implements PaymentChannel {

    @Override
    public String channelMode() {
        return "BI-FAST-SIMULATOR";
    }
}
