package com.example.belajar.latihan4;

import jakarta.annotation.PostConstruct;
import jakarta.annotation.PreDestroy;
import java.util.List;
import java.util.UUID;
import java.util.concurrent.CopyOnWriteArrayList;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.beans.factory.config.ConfigurableBeanFactory;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.context.annotation.Scope;
import org.springframework.stereotype.Component;

@Configuration(proxyBeanMethods = false)
public class PrototypeLifecycleConfig {

    @Component
    @Scope(ConfigurableBeanFactory.SCOPE_PROTOTYPE)
    public static class AuditSessionToken {
        private final UUID tokenId = UUID.randomUUID();

        public UUID tokenId() {
            return tokenId;
        }
    }

    public static class AuditJobRunner {
        private final ObjectProvider<AuditSessionToken> tokenProvider;
        private final List<String> lifecycleLog = new CopyOnWriteArrayList<>();

        public AuditJobRunner(ObjectProvider<AuditSessionToken> tokenProvider) {
            this.tokenProvider = tokenProvider;
        }

        @PostConstruct
        void onStart() {
            lifecycleLog.add("INIT");
        }

        @PreDestroy
        void onStop() {
            lifecycleLog.add("DESTROY");
        }

        public UUID nextTokenId() {
            return tokenProvider.getObject().tokenId();
        }

        public List<String> lifecycleLog() {
            return List.copyOf(lifecycleLog);
        }
    }

    @Bean
    AuditJobRunner auditJobRunner(ObjectProvider<AuditSessionToken> tokenProvider) {
        return new AuditJobRunner(tokenProvider);
    }
}
