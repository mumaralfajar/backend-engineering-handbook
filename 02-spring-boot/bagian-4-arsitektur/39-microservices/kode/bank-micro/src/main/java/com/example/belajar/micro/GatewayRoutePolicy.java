package com.example.belajar.micro;

import java.util.UUID;
import org.springframework.stereotype.Component;

@Component
public class GatewayRoutePolicy {
    public record ResolvedRoute(String targetService, String rewrittenPath, String traceId) {
    }

    public ResolvedRoute resolve(String requestPath, String incomingTraceId) {
        String traceId = (incomingTraceId == null || incomingTraceId.isBlank())
                ? UUID.randomUUID().toString()
                : incomingTraceId;

        if (requestPath.startsWith("/api/v1/notifications")) {
            return new ResolvedRoute("notification-service", requestPath, traceId);
        }
        if (requestPath.startsWith("/api/v1/transfers") || requestPath.startsWith("/api/v1/micro")) {
            return new ResolvedRoute("corebanking-app", requestPath, traceId);
        }
        throw new IllegalArgumentException("Rute gateway tidak dikenal: " + requestPath);
    }
}
