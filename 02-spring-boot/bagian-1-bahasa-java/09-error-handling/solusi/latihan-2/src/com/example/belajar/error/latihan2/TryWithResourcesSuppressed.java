package com.example.belajar.error.latihan2;

import java.io.IOException;

public final class TryWithResourcesSuppressed {
    static final class SesiCloseRusak implements AutoCloseable {
        boolean closed = false;

        @Override
        public void close() throws IOException {
            closed = true;
            throw new IOException("Error saat close");
        }
    }

    public static void main(String[] args) {
        SesiCloseRusak ref = new SesiCloseRusak();
        String sup = "";
        try (ref) {
            throw new IllegalStateException("Error body");
        } catch (IllegalStateException | IOException ex) {
            if (ex.getSuppressed().length > 0) {
                sup = ex.getSuppressed()[0].getClass().getSimpleName();
            }
        }
        System.out.println("Closed=" + ref.closed + " | Suppressed=" + sup);
    }
}
