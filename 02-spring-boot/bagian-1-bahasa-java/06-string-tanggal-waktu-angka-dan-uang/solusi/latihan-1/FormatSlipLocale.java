import java.math.BigDecimal;
import java.text.NumberFormat;
import java.util.Locale;

public class FormatSlipLocale {
    public static void main(String[] args) {
        String a = "SLIP";
        String b = a + "-001";
        boolean refSama = (a == b);

        NumberFormat curr = NumberFormat.getCurrencyInstance(Locale.of("id", "ID"));
        String nominal = curr.format(new BigDecimal("5750250.00"));
        StringBuilder sb = new StringBuilder();
        sb.append("refSama=").append(refSama).append(" | ").append(b).append(" -> ").append(nominal);
        System.out.println(sb);
    }
}
