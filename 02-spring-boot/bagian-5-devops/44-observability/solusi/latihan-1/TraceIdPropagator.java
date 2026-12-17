public class TraceIdPropagator {
    static String extractTraceId(String traceparent) {
        String[] parts = traceparent.split("-");
        if (parts.length < 2 || !parts[1].matches("[0-9a-fA-F]{32}")) {
            throw new IllegalArgumentException("Header traceparent invalid");
        }
        return parts[1];
    }

    public static void main(String[] args) {
        String id = extractTraceId("00-4bf92f3577b34da6a3ce929d0e0e4736-00f067aa0ba902b7-01");
        assert id.equals("4bf92f3577b34da6a3ce929d0e0e4736");
        System.out.println("LULUS: TraceIdPropagator");
    }
}
