package com.example.belajar.oop2.latihan3;

import java.util.Objects;

public final class SealedDanKomposisi {
    sealed interface Rute permits InternalRute, EksternalRute {}
    record InternalRute(String cabang) implements Rute {}
    record EksternalRute(String sandi) implements Rute {}

    interface Pemformat {
        String label(Rute r);
    }

    static final class RouterLayanan {
        private final Pemformat pemformat;

        RouterLayanan(Pemformat pemformat) {
            this.pemformat = pemformat;
        }

        String proses(Rute r) {
            return pemformat.label(r);
        }
    }

    static final class KodeRef {
        private final String kode;

        KodeRef(String kode) {
            this.kode = kode;
        }

        @Override
        public boolean equals(Object o) {
            return o instanceof KodeRef other && Objects.equals(kode, other.kode);
        }

        @Override
        public int hashCode() {
            return Objects.hash(kode);
        }
    }

    public static void main(String[] args) {
        RouterLayanan svc = new RouterLayanan(r -> switch (r) {
            case InternalRute(var c) -> "INTERNAL:" + c;
            case EksternalRute(var s) -> "EKSTERNAL:" + s;
        });
        String out = svc.proses(new InternalRute("BDG"));
        boolean eq = new KodeRef("R-1").equals(new KodeRef("R-1"));
        System.out.println("Rute=" + out + " | RefEquals=" + eq);
    }
}
