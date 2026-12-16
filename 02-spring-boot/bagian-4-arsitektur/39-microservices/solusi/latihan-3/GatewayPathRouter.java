import java.util.UUID;

public class GatewayPathRouter {
    record RouteDecision(String service, String path, String traceId) {}

    static RouteDecision route(String path, String traceIdHeader) {
        String traceId = (traceIdHeader == null || traceIdHeader.isBlank())
                ? UUID.randomUUID().toString()
                : traceIdHeader;
        if (path.startsWith("/api/v1/notifications")) {
            return new RouteDecision("notification-service", path, traceId);
        }
        if (path.startsWith("/api/v1/transfers")) {
            return new RouteDecision("corebanking-app", path, traceId);
        }
        throw new IllegalArgumentException("Path tidak terdaftar: " + path);
    }

    public static void main(String[] args) {
        RouteDecision d1 = route("/api/v1/notifications/send", null);
        assert d1.service().equals("notification-service");
        assert !d1.traceId().isBlank();

        RouteDecision d2 = route("/api/v1/transfers/intrabank", "trace-123");
        assert d2.service().equals("corebanking-app");
        assert d2.traceId().equals("trace-123");
        System.out.println("LULUS: GatewayPathRouter");
    }
}
