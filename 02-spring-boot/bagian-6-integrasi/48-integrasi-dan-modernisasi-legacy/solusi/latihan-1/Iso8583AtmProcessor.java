import java.util.HashSet;
import java.util.Set;

public class Iso8583AtmProcessor {
    private long balance = 1_000_000L;
    private final Set<String> reversed = new HashSet<>();

    String process(String mti, String code, long amount, String stan, boolean pinOk) {
        if ("0420".equals(mti)) {
            if (reversed.add(stan)) balance += amount;
            return "0430:00";
        }
        if (!pinOk) return "0210:55";
        if (amount > 2_500_000L) return "0210:61";
        if ("011000".equals(code) && balance < amount) return "0210:51";
        if ("011000".equals(code)) balance -= amount;
        return "0210:00";
    }

    public static void main(String[] args) {
        var atm = new Iso8583AtmProcessor();
        assert "0210:55".equals(atm.process("0200", "011000", 100_000, "1", false));
        assert "0210:51".equals(atm.process("0200", "011000", 1_500_000, "2", true));
        assert "0210:00".equals(atm.process("0200", "011000", 400_000, "3", true));
        assert "0430:00".equals(atm.process("0420", "011000", 400_000, "3", true));
        assert "0430:00".equals(atm.process("0420", "011000", 400_000, "3", true));
        assert atm.balance == 1_000_000L;
        System.out.println("LULUS Iso8583AtmProcessor");
    }
}
