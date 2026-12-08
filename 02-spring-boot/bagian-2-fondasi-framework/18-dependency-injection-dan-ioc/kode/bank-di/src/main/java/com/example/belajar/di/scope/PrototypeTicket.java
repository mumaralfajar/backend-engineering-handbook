// File: bank-di/src/main/java/com/example/belajar/di/scope/PrototypeTicket.java
package com.example.belajar.di.scope;

import java.util.UUID;
import org.springframework.beans.factory.config.ConfigurableBeanFactory;
import org.springframework.context.annotation.Scope;
import org.springframework.stereotype.Component;

@Component
@Scope(ConfigurableBeanFactory.SCOPE_PROTOTYPE)
public class PrototypeTicket {

    private final UUID ticketId = UUID.randomUUID();

    public UUID getTicketId() {
        return ticketId;
    }
}
