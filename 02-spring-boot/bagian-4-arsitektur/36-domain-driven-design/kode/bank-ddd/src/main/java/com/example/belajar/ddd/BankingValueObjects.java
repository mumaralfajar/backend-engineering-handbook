package com.example.belajar.ddd;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.util.Objects;

public final class BankingValueObjects {
    private BankingValueObjects() {
    }

    public record Money(BigDecimal amount, String currency) {
        public Money {
            Objects.requireNonNull(amount, "Nominal wajib diisi");
            Objects.requireNonNull(currency, "Mata uang wajib diisi");
            if (currency.isBlank()) {
                throw new IllegalArgumentException("Mata uang tidak boleh kosong");
            }
            amount = amount.setScale(2, RoundingMode.HALF_UP);
            if (amount.compareTo(BigDecimal.ZERO) < 0) {
                throw new IllegalArgumentException("Nominal uang tidak boleh negatif");
            }
        }

        public static Money idr(long rupiah) {
            return new Money(BigDecimal.valueOf(rupiah), "IDR");
        }

        public Money add(Money other) {
            requireSameCurrency(other);
            return new Money(this.amount.add(other.amount), this.currency);
        }

        public Money subtract(Money other) {
            requireSameCurrency(other);
            if (this.amount.compareTo(other.amount) < 0) {
                throw new IllegalStateException("Saldo tidak mencukupi (BR-04)");
            }
            return new Money(this.amount.subtract(other.amount), this.currency);
        }

        public boolean isGreaterThan(Money other) {
            requireSameCurrency(other);
            return this.amount.compareTo(other.amount) > 0;
        }

        private void requireSameCurrency(Money other) {
            if (!this.currency.equals(other.currency)) {
                throw new IllegalArgumentException("Mata uang tidak cocok: " + this.currency + " vs " + other.currency);
            }
        }
    }

    public record AccountNumber(String value) {
        public AccountNumber {
            Objects.requireNonNull(value, "Nomor rekening wajib diisi");
            if (!value.matches("\\d{10}") || !isValidLuhn(value)) {
                throw new IllegalArgumentException("Nomor rekening tidak lolos validasi Luhn 10 digit (BR-36)");
            }
        }

        public static boolean isValidLuhn(String digits) {
            int sum = 0;
            boolean alternate = false;
            for (int i = digits.length() - 1; i >= 0; i--) {
                int n = digits.charAt(i) - '0';
                if (alternate) {
                    n *= 2;
                    if (n > 9) {
                        n -= 9;
                    }
                }
                sum += n;
                alternate = !alternate;
            }
            return sum % 10 == 0;
        }
    }
}
