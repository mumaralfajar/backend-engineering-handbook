package com.example.belajar.pipeline.config;

import org.springframework.core.Ordered;

/** Satu tempat untuk urutan filter: angka lebih kecil dijalankan lebih dulu. */
public final class FilterOrder {

    public static final int CORRELATION_ID = Ordered.HIGHEST_PRECEDENCE + 10;
    public static final int ACCESS_LOG = Ordered.HIGHEST_PRECEDENCE + 20;
    public static final int CORS = Ordered.HIGHEST_PRECEDENCE + 30;
    public static final int CHANNEL_HEADER = Ordered.HIGHEST_PRECEDENCE + 40;

    private FilterOrder() {
    }
}
