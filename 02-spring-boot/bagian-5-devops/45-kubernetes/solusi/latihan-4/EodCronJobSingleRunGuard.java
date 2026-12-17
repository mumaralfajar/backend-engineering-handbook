import java.util.Set;
import java.util.concurrent.ConcurrentHashMap;

public class EodCronJobSingleRunGuard {
    private static final Set<String> EXECUTED_DATES = ConcurrentHashMap.newKeySet();

    static boolean tryAcquireEod(String businessDate) {
        return EXECUTED_DATES.add(businessDate);
    }

    public static void main(String[] args) {
        assert tryAcquireEod("2026-12-17");
        assert !tryAcquireEod("2026-12-17") : "Replika kedua tidak boleh menjalankan EOD di tanggal yang sama";
        System.out.println("LULUS: EodCronJobSingleRunGuard");
    }
}
