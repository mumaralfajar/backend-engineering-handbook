package com.example.belajar;

import java.util.List;
import java.util.Map;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/jvm")
public class JvmDiagnosticsController {

    private final JvmDiagnosticsService service;

    public JvmDiagnosticsController(JvmDiagnosticsService service) {
        this.service = service;
    }

    @GetMapping("/snapshot")
    public Map<String, Object> snapshot() {
        return service.captureJvmSnapshot();
    }

    @PostMapping("/gc-health")
    public Map<String, Object> gcHealth(@RequestBody Map<String, Object> req) {
        @SuppressWarnings("unchecked")
        List<Number> raw = (List<Number>) req.getOrDefault("pausesMs", List.of(12.5, 18.0));
        List<Double> pauses = raw.stream().map(Number::doubleValue).toList();
        double slo = ((Number) req.getOrDefault("sloMaxMs", 200.0)).doubleValue();
        return service.evaluateGcPauses(pauses, slo);
    }

    @GetMapping("/jcmd")
    public Map<String, String> jcmd(@RequestParam(defaultValue = "cpu-spike") String symptom) {
        return Map.of("symptom", symptom, "command", service.suggestJcmd(symptom));
    }
}
