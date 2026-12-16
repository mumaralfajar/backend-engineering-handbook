import java.math.BigDecimal;

public final class Iso8583AclMapper {
    record WithdrawCmd(String accountNo, BigDecimal amount) {}

    public static WithdrawCmd fromIso(String de3, String de4, String de102) {
        if (!"011000".equals(de3)) throw new IllegalArgumentException("Processing code bukan tarik tunai");
        return new WithdrawCmd(de102, new BigDecimal(Long.parseLong(de4)));
    }

    public static void main(String[] args) {
        WithdrawCmd cmd = fromIso("011000", "000000250000", "9010000017");
        assert "9010000017".equals(cmd.accountNo()) && cmd.amount().compareTo(new BigDecimal("250000")) == 0;
        System.out.println("LULUS Iso8583AclMapper");
    }
}
