package com.example.belajar.docker;

import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.Map;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
public class DockerPolicyController {
    @GetMapping("/actuator/health/liveness")
    public Map<String, String> liveness() {
        return Map.of("status", "UP");
    }

    @GetMapping("/actuator/health/readiness")
    public Map<String, String> readiness() {
        return Map.of("status", "UP");
    }

    @GetMapping("/api/v1/docker/audit")
    public Map<String, Object> auditDockerFiles() throws IOException {
        String dockerfile = Files.readString(Path.of("Dockerfile"));
        String dockerignore = Files.readString(Path.of(".dockerignore"));

        boolean multiStage = dockerfile.contains("AS builder") && dockerfile.contains("AS runner");
        boolean layeredJar = dockerfile.contains("-Djarmode=tools") && dockerfile.contains("extract --layers");
        boolean nonRoot = dockerfile.contains("USER appuser");
        boolean jreRunner = dockerfile.contains("eclipse-temurin:25-jre-alpine");
        boolean ignoreClean = dockerignore.contains("target/") && dockerignore.contains(".env");

        return Map.of(
                "multiStage", multiStage,
                "layeredJar", layeredJar,
                "nonRoot", nonRoot,
                "jreRunner", jreRunner,
                "ignoreClean", ignoreClean,
                "compliant", multiStage && layeredJar && nonRoot && jreRunner && ignoreClean
        );
    }
}
