package com.example.belajar.latihan4.product;

import java.math.BigDecimal;
import java.util.List;
import org.springframework.stereotype.Component;

// Sengaja package-private: tidak bisa diimpor dari package fitur lain.
@Component
class ProductCatalogStore {

    List<BankProduct> loadAll() {
        return List.of(
                new BankProduct("TAB-REGULER", new BigDecimal("50000.00")),
                new BankProduct("TAB-MUDA", new BigDecimal("10000.00"))
        );
    }
}
