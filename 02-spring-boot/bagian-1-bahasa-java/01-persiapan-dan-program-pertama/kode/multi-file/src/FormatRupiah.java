// File: multi-file/src/FormatRupiah.java

import java.math.BigDecimal;
import java.text.NumberFormat;
import java.util.Locale;

public final class FormatRupiah {
    private FormatRupiah() {}

    public static String format(BigDecimal nominal) {
        NumberFormat formatter = NumberFormat.getCurrencyInstance(Locale.of("id", "ID"));
        return formatter.format(nominal);
    }
}
