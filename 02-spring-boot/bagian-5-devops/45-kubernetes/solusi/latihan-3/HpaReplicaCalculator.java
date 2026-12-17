public class HpaReplicaCalculator {
    static int targetReplicas(int current, double cpuPct, double targetPct, int min, int max) {
        int desired = (int) Math.ceil(current * (cpuPct / targetPct));
        return Math.max(min, Math.min(max, desired));
    }

    public static void main(String[] args) {
        assert targetReplicas(2, 140.0, 70.0, 2, 8) == 4;
        assert targetReplicas(6, 200.0, 70.0, 2, 8) == 8;
        System.out.println("LULUS: HpaReplicaCalculator");
    }
}
