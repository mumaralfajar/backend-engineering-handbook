import java.math.BigDecimal;
import java.math.RoundingMode;
import java.util.Objects;

public class MoneyValueObject {
    public record Money(BigDecimal amount, String currency) {
        public Money {
            Objects.requireNonNull(amount);
            Objects.requireNonNull(currency);
            if (currency.isBlank()) {
                throw new IllegalArgumentException("Mata uang kosong");
            }
            amount = amount.setScale(2, RoundingMode.HALF_UP);
            if (amount.compareTo(BigDecimal.ZERO) < 0) {
                throw new IllegalArgumentException("Nominal negatif");
            }
        }

        public Money add(Money other) {
            if (!currency.equals(other.currency)) {
                throw new IllegalArgumentException("Mata uang berbeda");
            }
            return new Money(amount.add(other.amount), currency);
        }

        public Money subtract(Money other) {
            if (!currency.equals(other.currency)) {
                throw new IllegalArgumentException("Mata uang berbeda");
            }
            if (amount.compareTo(other.amount) < 0) {
                throw new IllegalStateException("Saldo tidak mencukupi");
            }
            return new Money(amount.subtract(other.amount), currency);
        }
    }

    public static void main(String[] args) {
        Money a = new Money(BigDecimal.valueOf(500_000), "IDR");
        Money b = new Money(BigDecimal.valueOf(150_000), "IDR");
        assert a.add(b).amount().compareTo(new BigDecimal("650000.00")) == 0;
        assert a.subtract(b).amount().compareTo(new BigDecimal("350000.00")) == 0;

        boolean mismatchThrown = false;
        try {
            a.add(new Money(BigDecimal.TEN, "USD"));
        } catch (IllegalArgumentException ex) {
            mismatchThrown = true;
        }
        assert mismatchThrown;
        System.out.println("LULUS: MoneyValueObject");
    }
}
