package com.example.belajar.oop.latihan2;

import java.math.BigDecimal;
import java.util.ArrayList;
import java.util.List;

public final class EnkapsulasiDompet {
    private BigDecimal saldo;
    private final List<String> riwayat = new ArrayList<>();

    public EnkapsulasiDompet(BigDecimal awal) {
        if (awal.compareTo(BigDecimal.ZERO) < 0) throw new IllegalArgumentException("Negatif");
        this.saldo = awal;
        this.riwayat.add("AWAL:" + awal.toPlainString());
    }

    public void tambah(BigDecimal nominal) {
        if (nominal.compareTo(BigDecimal.ZERO) <= 0) throw new IllegalArgumentException("Harus positif");
        this.saldo = this.saldo.add(nominal);
        this.riwayat.add("TAMBAH:" + nominal.toPlainString());
    }

    public List<String> getRiwayat() {
        return List.copyOf(riwayat);
    }

    public static void main(String[] args) {
        EnkapsulasiDompet d = new EnkapsulasiDompet(new BigDecimal("100000.00"));
        d.tambah(new BigDecimal("50000.00"));
        boolean dilindungi = false;
        try {
            d.getRiwayat().add("ILEGAL");
        } catch (UnsupportedOperationException ex) {
            dilindungi = true;
        }
        System.out.println("Saldo=" + d.saldo.toPlainString() + " | RiwayatDilindungi=" + dilindungi);
    }
}
