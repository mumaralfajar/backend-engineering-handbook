package com.example.belajar.oop2.latihan2;

import java.math.BigDecimal;

public final class InterfaceDefaultStatic {
    interface KanalTransfer {
        String kode();
        BigDecimal biaya();

        default String ringkas() {
            return "Kanal=" + kode() + " biaya=" + biaya().toPlainString();
        }

        static KanalTransfer sknStandar() {
            return new Skn();
        }
    }

    static final class Skn implements KanalTransfer {
        @Override
        public String kode() {
            return "SKN";
        }

        @Override
        public BigDecimal biaya() {
            return new BigDecimal("2900.00");
        }
    }

    public static void main(String[] args) {
        KanalTransfer k = KanalTransfer.sknStandar();
        System.out.println(k.ringkas());
    }
}
