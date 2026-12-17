import java.util.ArrayList;
import java.util.Collections;
import java.util.List;

public class GcPauseAnalyzer {
    static double p99(List<Double> pauses) {
        List<Double> sorted = new ArrayList<>(pauses);
        Collections.sort(sorted);
        int idx = (int) Math.ceil(0.99 * sorted.size()) - 1;
        return sorted.get(Math.max(0, idx));
    }

    public static void main(String[] args) {
        assert p99(List.of(10.0, 15.0, 220.0)) > 200.0;
        assert p99(List.of(10.0, 15.0, 45.0)) <= 200.0;
        System.out.println("LULUS GcPauseAnalyzer");
    }
}
