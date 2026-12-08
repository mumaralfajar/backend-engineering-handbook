// File: bank-anatomi/src/main/java/com/example/belajar/anatomi/product/ProductController.java
package com.example.belajar.anatomi.product;

import java.util.List;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/v1/products")
public class ProductController {

    private final ProductService productService;

    public ProductController(ProductService productService) {
        this.productService = productService;
    }

    @GetMapping
    public List<SavingsProduct> daftarProduk() {
        return productService.semuaProduk();
    }

    @GetMapping("/{code}")
    public ResponseEntity<SavingsProduct> detailProduk(@PathVariable String code) {
        return productService.cariBerdasarkanKode(code)
                .map(ResponseEntity::ok)
                .orElseGet(() -> ResponseEntity.notFound().build());
    }
}
