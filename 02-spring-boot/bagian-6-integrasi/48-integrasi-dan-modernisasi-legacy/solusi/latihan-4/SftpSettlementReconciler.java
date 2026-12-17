import java.math.BigDecimal;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;

public class SftpSettlementReconciler {
    static List<String> findMismatches(Map<String, BigDecimal> internal, List<String> csvLines) {
        List<String> diffs = new ArrayList<>();
        for (String line : csvLines) {
            String[] p = line.split(",");
            String ref = p[0];
            BigDecimal amt = new BigDecimal(p[1]);
            if (!internal.containsKey(ref) || internal.get(ref).compareTo(amt) != 0) {
                diffs.add(ref);
            }
        }
        return diffs;
    }

    public static void main(String[] args) {
        var internal = Map.of("R1", new BigDecimal("100000.00"), "R2", new BigDecimal("50000.00"));
        var diffs = findMismatches(internal, List.of("R1,100000.00", "R2,45000.00"));
        assert diffs.equals(List.of("R2"));
        System.out.println("LULUS SftpSettlementReconciler");
    }
}
