package com.example.belajar.modul15.latihan2;

import java.math.BigDecimal;
import java.math.RoundingMode;

public final class ProsesValas {
    public interface KursGateway {
        BigDecimal ambilKursJual(String mataUang);
    }

    public interface NotifPencairanGateway {
        void kirimKonfirmasi(String idNasabah, BigDecimal nilaiRupiah);
    }

    private final KursGateway kursGateway;
    private final NotifPencairanGateway notifGateway;

    public ProsesValas(KursGateway kursGateway, NotifPencairanGateway notifGateway) {
        this.kursGateway = kursGateway;
        this.notifGateway = notifGateway;
    }

    public BigDecimal cairkan(String idNasabah, String mataUang, BigDecimal jumlahValas) {
        if (jumlahValas.compareTo(BigDecimal.ZERO) <= 0) {
            throw new IllegalArgumentException("Jumlah valas minimal > 0");
        }
        BigDecimal rupiah = jumlahValas
                .multiply(kursGateway.ambilKursJual(mataUang))
                .setScale(2, RoundingMode.HALF_UP);
        notifGateway.kirimKonfirmasi(idNasabah, rupiah);
        return rupiah;
    }
}
