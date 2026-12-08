package com.example.belajar.latihan4.product;

import java.util.List;
import org.springframework.stereotype.Service;

@Service
public class ProductCatalogService {

    private final ProductCatalogStore store;

    ProductCatalogService(ProductCatalogStore store) {
        this.store = store;
    }

    public List<BankProduct> listProducts() {
        return store.loadAll();
    }
}
