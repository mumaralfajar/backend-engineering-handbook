package com.example.belajar.pipeline;

import static org.assertj.core.api.Assertions.assertThat;

import com.example.belajar.pipeline.logging.MdcTaskDecorator;
import java.util.concurrent.Executors;
import java.util.concurrent.atomic.AtomicReference;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.Test;
import org.slf4j.MDC;

class MdcThreadTest {

    @AfterEach
    void clear() {
        MDC.clear();
    }

    @Test
    void virtualThreadBaruTidakMewarisiMdc() throws Exception {
        MDC.put("correlationId", "induk");
        var seen = new AtomicReference<>("belum diisi");

        Thread.ofVirtual().start(() -> seen.set(MDC.get("correlationId"))).join();

        assertThat(seen.get()).isNull();
    }

    @Test
    void threadPoolMembawaSisaMdcBilaTidakDibersihkan() throws Exception {
        try (var executor = Executors.newSingleThreadExecutor()) {
            executor.submit(() -> MDC.put("correlationId", "request-A")).get();

            String leaked = executor.submit(() -> MDC.get("correlationId")).get();

            assertThat(leaked).isEqualTo("request-A");
        }
    }

    @Test
    void taskDecoratorMenyalinLaluMemulihkan() throws Exception {
        try (var executor = Executors.newSingleThreadExecutor()) {
            var seen = new AtomicReference<String>();
            MDC.put("correlationId", "request-B");
            Runnable task = new MdcTaskDecorator().decorate(() -> seen.set(MDC.get("correlationId")));
            MDC.clear();

            executor.submit(task).get();
            String after = executor.submit(() -> MDC.get("correlationId")).get();

            assertThat(seen.get()).isEqualTo("request-B");
            assertThat(after).isNull();
        }
    }
}
