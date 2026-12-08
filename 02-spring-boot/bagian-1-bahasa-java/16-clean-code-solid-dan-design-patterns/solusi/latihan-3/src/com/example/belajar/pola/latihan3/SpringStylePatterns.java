package com.example.belajar.pola.latihan3;

import java.lang.reflect.Proxy;

public final class SpringStylePatterns {
    abstract static class TemplateQuery {
        final String eksekusi() {
            return "CONN_OPEN->" + query() + "->CONN_CLOSE";
        }
        protected abstract String query();
    }

    public interface RepoNasabah {
        String cariNama(String id);
    }

    public static void main(String[] args) {
        var template = new TemplateQuery() {
            @Override
            protected String query() {
                return "SELECT_NASABAH";
            }
        };
        RepoNasabah asli = id -> "Sari-" + id;
        RepoNasabah proxy = (RepoNasabah) Proxy.newProxyInstance(
                RepoNasabah.class.getClassLoader(),
                new Class<?>[] {RepoNasabah.class},
                (p, m, a) -> "PROXIED[" + m.invoke(asli, a) + "]");
        System.out.println("JAVA_SPRING_STYLE_OK | " + template.eksekusi() + " | " + proxy.cariNama("01"));
    }
}
