public final class LuhnAccountValidator {
    public static boolean isValid(String acc) {
        if (acc == null || !acc.matches("\\d{10}")) {
            return false;
        }
        int sum = 0;
        boolean dbl = false;
        for (int i = acc.length() - 1; i >= 0; i--) {
            int d = acc.charAt(i) - '0';
            if (dbl) {
                d *= 2;
                if (d > 9) d -= 9;
            }
            sum += d;
            dbl = !dbl;
        }
        return sum % 10 == 0;
    }

    public static void main(String[] args) {
        assert isValid("9010000017") : "9010000017 harus valid";
        assert isValid("9020000015") : "9020000015 harus valid";
        assert !isValid("9010000018") : "Digit cek salah wajib ditolak";
        System.out.println("LULUS LuhnAccountValidator");
    }
}
