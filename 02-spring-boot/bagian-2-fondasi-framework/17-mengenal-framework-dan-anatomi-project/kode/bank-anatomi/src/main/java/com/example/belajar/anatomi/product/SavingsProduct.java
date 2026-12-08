// File: bank-anatomi/src/main/java/com/example/belajar/anatomi/product/SavingsProduct.java
package com.example.belajar.anatomi.product;

import java.math.BigDecimal;

public record SavingsProduct(
        String code,
        String name,
        BigDecimal minBalance,
        BigDecimal monthlyAdminFee
) {
}
