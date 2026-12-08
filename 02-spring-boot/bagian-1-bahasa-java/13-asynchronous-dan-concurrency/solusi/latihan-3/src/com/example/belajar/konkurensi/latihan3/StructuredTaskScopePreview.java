package com.example.belajar.konkurensi.latihan3;

import java.util.concurrent.StructuredTaskScope;

public final class StructuredTaskScopePreview {
    public static void main(String[] args) throws Exception {
        try (var scope = StructuredTaskScope.open()) {
            var s1 = scope.fork(() -> "SALDO_OK");
            var s2 = scope.fork(() -> "LIMIT_OK");
            scope.join();
            System.out.println("SCOPE_JOIN=" + s1.get() + "+" + s2.get());
        }
    }
}
