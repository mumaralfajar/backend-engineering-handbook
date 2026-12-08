// File: bank-anatomi/src/main/java/com/example/belajar/anatomi/product/ProductService.java
package com.example.belajar.anatomi.product;

import java.math.BigDecimal;
import java.util.List;
import java.util.Optional;
import org.springframework.stereotype.Service;

@Service
public class ProductService {

    private final List<SavingsProduct> catalog = List.of(
            new SavingsProduct(
                    "TAB-REGULER",
                    "Tabungan Kenari Reguler",
                    new BigDecimal("50000.00"),
                    new BigDecimal("10000.00")
            ),
            new SavingsProduct(
                    "TAB-MUDA",
                    "Tabungan Kenari Muda",
                    new BigDecimal("10000.00"),
                    new BigDecimal("0.00")
            )
    );

    public List<SavingsProduct> semuaProduk() {
        return catalog;
    }

    public Optional<SavingsProduct> cariBerdasarkanKode(String code) {
        return catalog.stream()
                .filter(p -> p.code().equalsIgnoreCase(code))
                .findFirst();
    }
}
