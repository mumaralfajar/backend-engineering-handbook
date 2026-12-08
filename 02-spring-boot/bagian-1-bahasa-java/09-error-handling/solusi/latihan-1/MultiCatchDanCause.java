public class MultiCatchDanCause {
    static class BankGatewayException extends RuntimeException {
        BankGatewayException(String msg, Throwable cause) {
            super(msg, cause);
        }
    }

    public static void main(String[] args) {
        String multi = "";
        try {
            int x = 10 / 0;
            System.out.println(x);
        } catch (ArithmeticException | NumberFormatException ex) {
            multi = ex.getClass().getSimpleName();
        }

        String causeName = "";
        try {
            try {
                throw new IllegalArgumentException("Nominal minus");
            } catch (IllegalArgumentException ex) {
                throw new BankGatewayException("Gagal kirim", ex);
            }
        } catch (BankGatewayException ex) {
            causeName = ex.getCause().getClass().getSimpleName();
        }

        System.out.println("Multi=" + multi + " | Cause=" + causeName);
    }
}
