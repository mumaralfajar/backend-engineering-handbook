package com.example.belajar;

import java.util.Map;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/kotlin-bridge")
public class KotlinInteropController {

    private final KotlinInteropBridgeService service;

    public KotlinInteropController(KotlinInteropBridgeService service) {
        this.service = service;
    }

    @GetMapping("/null-safe")
    public Map<String, String> nullSafe(@RequestParam(required = false) String branchCode) {
        return Map.of("resolvedBranch", service.elvisDisplayBranch(branchCode));
    }

    @GetMapping("/proxy-check")
    public Map<String, Object> proxyCheck(
            @RequestParam(defaultValue = "true") boolean isSpringBean,
            @RequestParam(defaultValue = "true") boolean isFinalClass,
            @RequestParam(defaultValue = "true") boolean hasAllOpenPlugin) {
        return service.validateAllOpenProxy(isSpringBean, isFinalClass, hasAllOpenPlugin);
    }
}
