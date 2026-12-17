public class PrometheusBusinessMetrics {
    static String formatCounter(String type, String channel, String status, long count) {
        return "corebanking_transactions_total{type=\"" + type + "\",channel=\"" + channel + "\",status=\"" + status + "\"} " + count;
    }

    public static void main(String[] args) {
        String line = formatCounter("DEPOSIT", "TELLER", "SUCCESS", 42L);
        assert line.equals("corebanking_transactions_total{type=\"DEPOSIT\",channel=\"TELLER\",status=\"SUCCESS\"} 42");
        System.out.println("LULUS: PrometheusBusinessMetrics");
    }
}
