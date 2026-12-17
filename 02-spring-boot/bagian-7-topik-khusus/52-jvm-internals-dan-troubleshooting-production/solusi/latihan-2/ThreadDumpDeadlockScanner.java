import java.util.HashSet;
import java.util.Map;
import java.util.Set;

public class ThreadDumpDeadlockScanner {
    static boolean hasDeadlock(Map<String, String> waitingFor) {
        for (String start : waitingFor.keySet()) {
            Set<String> seen = new HashSet<>();
            String cur = start;
            while (cur != null && waitingFor.containsKey(cur)) {
                if (!seen.add(cur)) return true;
                cur = waitingFor.get(cur);
            }
        }
        return false;
    }

    public static void main(String[] args) {
        assert hasDeadlock(Map.of("T1", "T2", "T2", "T1"));
        assert !hasDeadlock(Map.of("T1", "T2"));
        System.out.println("LULUS ThreadDumpDeadlockScanner");
    }
}
