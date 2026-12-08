// File: bank-di/src/main/java/com/example/belajar/di/scope/TicketDispenser.java
package com.example.belajar.di.scope;

import java.util.UUID;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.stereotype.Service;

@Service
public class TicketDispenser {

    private final ObjectProvider<PrototypeTicket> ticketProvider;

    // Memakai ObjectProvider mencegah prototype bean terperangkap menjadi singleton semu.
    public TicketDispenser(ObjectProvider<PrototypeTicket> ticketProvider) {
        this.ticketProvider = ticketProvider;
    }

    public UUID issueNewTicket() {
        return ticketProvider.getObject().getTicketId();
    }
}
