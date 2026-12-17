package com.example.belajar.k8s;

import java.util.ArrayList;
import java.util.List;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/v1/k8s")
public class K8sPolicyController {
    public record DeploymentSpec(
            int replicas,
            String livenessPath,
            String readinessPath,
            int terminationGracePeriodSeconds,
            boolean hasResourceLimits,
            boolean runAsNonRoot,
            boolean openShiftRandomUidReady
    ) {}

    public record ValidationResponse(boolean valid, List<String> errors) {}

    @PostMapping("/validate")
    public ValidationResponse validate(@RequestBody DeploymentSpec spec) {
        List<String> errors = new ArrayList<>();
        if (spec.replicas() < 2) {
            errors.add("Aplikasi stateless minimal 2 replika");
        }
        if (!"/actuator/health/liveness".equals(spec.livenessPath())) {
            errors.add("livenessProbe wajib ke /actuator/health/liveness");
        }
        if (!"/actuator/health/readiness".equals(spec.readinessPath())) {
            errors.add("readinessProbe wajib ke /actuator/health/readiness");
        }
        if (spec.terminationGracePeriodSeconds() < 30) {
            errors.add("terminationGracePeriodSeconds minimal 30 detik");
        }
        if (!spec.hasResourceLimits() || !spec.runAsNonRoot()) {
            errors.add("Wajib resource limits dan runAsNonRoot");
        }
        if (!spec.openShiftRandomUidReady()) {
            errors.add("Container belum siap arbitrary random UID OpenShift");
        }
        return new ValidationResponse(errors.isEmpty(), errors);
    }
}
