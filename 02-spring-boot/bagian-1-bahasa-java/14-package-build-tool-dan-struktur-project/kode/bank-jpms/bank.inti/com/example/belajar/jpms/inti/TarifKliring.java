// File: bank-jpms/bank.inti/com/example/belajar/jpms/inti/TarifKliring.java
package com.example.belajar.jpms.inti;

import com.example.belajar.jpms.internal.RumusInternal;
import java.math.BigDecimal;

public final class TarifKliring {
    private TarifKliring() {}

    public static BigDecimal hitungTarifResmi(BigDecimal nominal) {
        return RumusInternal.potongAdmin(nominal);
    }
}
