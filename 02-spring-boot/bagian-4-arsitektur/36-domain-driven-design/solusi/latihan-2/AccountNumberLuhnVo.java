public class AccountNumberLuhnVo {
    public record AccountNumber(String value) {
        public AccountNumber {
            if (value == null || !value.matches("\\d{10}") || !passesLuhn(value)) {
                throw new IllegalArgumentException("Nomor rekening tidak valid (BR-36)");
            }
        }

        private static boolean passesLuhn(String digits) {
            int sum = 0;
            boolean alt = false;
            for (int i = digits.length() - 1; i >= 0; i--) {
                int n = digits.charAt(i) - '0';
                if (alt) {
                    n *= 2;
                    if (n > 9) {
                        n -= 9;
                    }
                }
                sum += n;
                alt = !alt;
            }
            return sum % 10 == 0;
        }
    }

    public static void main(String[] args) {
        AccountNumber valid1 = new AccountNumber("9010000017");
        AccountNumber valid2 = new AccountNumber("9020000015");
        assert valid1.value().equals("9010000017");
        assert valid2.value().equals("9020000015");

        boolean rejected = false;
        try {
            new AccountNumber("9010000018");
        } catch (IllegalArgumentException ex) {
            rejected = true;
        }
        assert rejected;
        System.out.println("LULUS: AccountNumberLuhnVo");
    }
}
