public class GracefulShutdownSimulator {
    static String drainAndStop(int activeRequests) {
        int remaining = activeRequests;
        while (remaining > 0) {
            remaining--;
        }
        return remaining == 0 ? "STOPPED" : "FORCED_KILL";
    }

    public static void main(String[] args) {
        assert drainAndStop(5).equals("STOPPED");
        System.out.println("LULUS: GracefulShutdownSimulator");
    }
}
