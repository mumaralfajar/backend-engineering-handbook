// File: bank-di/src/main/java/com/example/belajar/di/lifecycle/BankCacheWarmup.java
package com.example.belajar.di.lifecycle;

import jakarta.annotation.PostConstruct;
import jakarta.annotation.PreDestroy;
import java.util.List;
import java.util.concurrent.CopyOnWriteArrayList;
import org.springframework.stereotype.Component;

@Component
public class BankCacheWarmup {

    private final List<String> events = new CopyOnWriteArrayList<>();
    private volatile String state = "CREATED";

    @PostConstruct
    void init() {
        this.state = "READY";
        events.add("POST_CONSTRUCT");
    }

    @PreDestroy
    void cleanup() {
        this.state = "STOPPED";
        events.add("PRE_DESTROY");
    }

    public String getState() {
        return state;
    }

    public List<String> getEvents() {
        return List.copyOf(events);
    }
}
