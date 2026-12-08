// File: bank-testing/src/main/java/com/example/belajar/testing/AuditTransferGateway.java
package com.example.belajar.testing;

import java.math.BigDecimal;

public interface AuditTransferGateway {
    void catat(String dariRekening, String keRekening, BigDecimal totalDidebit);
}
