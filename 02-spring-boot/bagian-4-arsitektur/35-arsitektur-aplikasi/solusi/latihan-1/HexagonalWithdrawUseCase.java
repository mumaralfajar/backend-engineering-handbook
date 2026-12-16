import java.math.BigDecimal;

public final class HexagonalWithdrawUseCase {
    interface AccountPort {
        BigDecimal balanceOf(String accountNo);
    }

    public static boolean canWithdraw(AccountPort port, String accountNo, BigDecimal amount) {
        return port.balanceOf(accountNo).subtract(amount).compareTo(new BigDecimal("50000.00")) >= 0;
    }

    public static void main(String[] args) {
        AccountPort fake = acc -> new BigDecimal("200000.00");
        assert canWithdraw(fake, "9010000017", new BigDecimal("150000.00"));
        assert !canWithdraw(fake, "9010000017", new BigDecimal("160000.00"));
        System.out.println("LULUS HexagonalWithdrawUseCase");
    }
}
