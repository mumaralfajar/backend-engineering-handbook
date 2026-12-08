package com.example.belajar.latihan4.product;

import static org.assertj.core.api.Assertions.assertThat;

import java.lang.reflect.Modifier;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;

@SpringBootTest
class ProductEncapsulationTest {

    @Autowired
    private ProductCatalogService catalogService;

    @Test
    void storeBersifatPackagePrivateDanTetapTerbacaLewatServicePublik() {
        assertThat(Modifier.isPublic(ProductCatalogStore.class.getModifiers())).isFalse();
        assertThat(Modifier.isPublic(ProductCatalogService.class.getModifiers())).isTrue();
        assertThat(catalogService.listProducts()).hasSize(2);
    }
}
