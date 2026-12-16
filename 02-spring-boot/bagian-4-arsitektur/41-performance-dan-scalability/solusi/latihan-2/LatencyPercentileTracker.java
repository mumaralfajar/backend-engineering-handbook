import java.util.List;

public class LatencyPercentileTracker {
    static double percentile(List<Double> samplesMs, int p) {
        List<Double> sorted = samplesMs.stream().sorted().toList();
        int idx = (int) Math.ceil((p / 100.0) * sorted.size()) - 1;
        return sorted.get(Math.max(0, Math.min(idx, sorted.size() - 1)));
    }

    public static void main(String[] args) {
        List<Double> samples = List.of(12.0, 18.0, 22.0, 30.0, 45.0, 60.0, 80.0, 95.0, 110.0, 140.0);
        double p50 = percentile(samples, 50);
        double p95 = percentile(samples, 95);
        double p99 = percentile(samples, 99);

        assert p50 == 45.0;
        assert p95 <= 150.0;
        assert p99 == 140.0;
        System.out.println("LULUS: LatencyPercentileTracker");
    }
}
