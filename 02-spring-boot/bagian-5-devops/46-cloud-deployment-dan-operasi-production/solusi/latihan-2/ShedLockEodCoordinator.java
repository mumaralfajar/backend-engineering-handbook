import java.util.Set;
import java.util.concurrent.ConcurrentHashMap;

public class ShedLockEodCoordinator {
    private final Set<String> locks = ConcurrentHashMap.newKeySet();

    public boolean tryLockEod(String businessDate) {
        return locks.add("eod:" + businessDate);
    }

    public static void main(String[] args) {
        ShedLockEodCoordinator coord = new ShedLockEodCoordinator();
        assert coord.tryLockEod("2026-12-17");
        assert !coord.tryLockEod("2026-12-17");
        System.out.println("LULUS: ShedLockEodCoordinator");
    }
}
