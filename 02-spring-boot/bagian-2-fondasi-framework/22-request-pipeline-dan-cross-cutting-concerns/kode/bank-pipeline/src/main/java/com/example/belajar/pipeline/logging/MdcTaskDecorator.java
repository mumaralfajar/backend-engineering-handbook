package com.example.belajar.pipeline.logging;

import java.util.Map;
import org.slf4j.MDC;
import org.springframework.core.task.TaskDecorator;

/** Menyalin MDC dari thread pengirim task ke thread yang menjalankannya. */
public class MdcTaskDecorator implements TaskDecorator {

    @Override
    public Runnable decorate(Runnable task) {
        // Baris ini berjalan di thread pengirim.
        Map<String, String> captured = MDC.getCopyOfContextMap();
        return () -> {
            // Baris di dalam lambda berjalan di thread pelaksana.
            Map<String, String> previous = MDC.getCopyOfContextMap();
            replace(captured);
            try {
                task.run();
            } finally {
                replace(previous);
            }
        };
    }

    private static void replace(Map<String, String> context) {
        if (context == null) {
            MDC.clear();
        } else {
            MDC.setContextMap(context);
        }
    }
}
