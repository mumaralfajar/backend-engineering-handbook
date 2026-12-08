package com.example.belajar.fungsional.latihan2;

import java.math.BigDecimal;
import java.util.List;
import java.util.Map;
import java.util.TreeMap;
import java.util.stream.Collectors;

public final class StreamCollectorsLaporan {
    public record Transaksi(String cabang, BigDecimal jumlah) {}

    public static void main(String[] args) {
        var data = List.of(
                new Transaksi("JAKARTA", new BigDecimal("300000.00")),
                new Transaksi("BANDUNG", new BigDecimal("150000.00")),
                new Transaksi("JAKARTA", new BigDecimal("200000.00"))
        );

        Map<String, BigDecimal> rekap = data.stream()
                .collect(Collectors.groupingBy(
                        Transaksi::cabang,
                        TreeMap::new,
                        Collectors.reducing(BigDecimal.ZERO, Transaksi::jumlah, BigDecimal::add)));

        System.out.println("BANDUNG=" + rekap.get("BANDUNG").toPlainString()
                + " | JAKARTA=" + rekap.get("JAKARTA").toPlainString());
    }
}
