package com.example.belajar.pipeline.latihan4;

import java.util.Map;
import java.util.concurrent.Callable;
import org.slf4j.MDC;

public final class MdcPropagation {

    private MdcPropagation() {
    }

    public static <T> Callable<T> wrap(Callable<T> task) {
        Map<String, String> captured = MDC.getCopyOfContextMap();
        return () -> {
            Map<String, String> previous = MDC.getCopyOfContextMap();
            replace(captured);
            try {
                return task.call();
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
