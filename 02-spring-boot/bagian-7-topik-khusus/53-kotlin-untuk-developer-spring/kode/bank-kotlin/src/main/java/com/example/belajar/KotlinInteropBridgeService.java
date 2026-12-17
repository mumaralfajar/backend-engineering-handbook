package com.example.belajar;

import java.util.Map;
import java.util.Optional;
import org.springframework.stereotype.Service;

@Service
public class KotlinInteropBridgeService {

    public sealed interface TransferOutcome permits TransferSuccess, TransferInsufficientFunds {}

    public record TransferSuccess(String ref, long amountIdr) implements TransferOutcome {}

    public record TransferInsufficientFunds(long balanceIdr, long requestedIdr) implements TransferOutcome {}

    public String elvisDisplayBranch(String nullableBranchCode) {
        return Optional.ofNullable(nullableBranchCode)
                .map(String::trim)
                .filter(s -> !s.isEmpty())
                .orElse("PUSAT-DEFAULT");
    }

    public Map<String, Object> validateAllOpenProxy(boolean isSpringBean, boolean isFinalClass, boolean hasAllOpenPlugin) {
        boolean cglibProxyReady = !isSpringBean || !isFinalClass || hasAllOpenPlugin;
        return Map.of(
                "cglibProxyReady", cglibProxyReady,
                "recommendation", cglibProxyReady ? "OK" : "Aktifkan plugin kotlin-spring (all-open)");
    }

    public String describeOutcome(TransferOutcome outcome) {
        return switch (outcome) {
            case TransferSuccess s -> "SUCCESS:" + s.ref() + ":" + s.amountIdr();
            case TransferInsufficientFunds f -> "INSUFFICIENT:" + f.balanceIdr() + "<" + f.requestedIdr();
        };
    }

    public String mapConcurrencyConcept(String kotlinConcept) {
        return switch (kotlinConcept) {
            case "suspend-function" -> "Java 25 Virtual Thread blocking-style method";
            case "kotlin-flow" -> "Reactor Flux / Java Stream";
            default -> "StructuredTaskScope";
        };
    }
}
