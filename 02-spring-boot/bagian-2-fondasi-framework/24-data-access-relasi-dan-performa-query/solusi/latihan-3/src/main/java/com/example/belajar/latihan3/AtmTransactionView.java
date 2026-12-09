// File: solusi/latihan-3/src/main/java/com/example/belajar/latihan3/AtmTransactionView.java
package com.example.belajar.latihan3;

import java.math.BigDecimal;

public interface AtmTransactionView {

    String getReferenceNumber();

    BigDecimal getAmount();

    AtmStatus getStatus();
}
