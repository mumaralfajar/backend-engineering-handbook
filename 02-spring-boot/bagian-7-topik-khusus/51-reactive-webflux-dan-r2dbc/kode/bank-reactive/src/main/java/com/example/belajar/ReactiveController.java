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
@RequestMapping("/api/reactive")
public class ReactiveController {

    private final ReactiveAdvisoryService service;

    public ReactiveController(ReactiveAdvisoryService service) {
        this.service = service;
    }

    @PostMapping("/backpressure")
    public Map<String, Object> backpressure(@RequestBody Map<String, Object> req) {
        @SuppressWarnings("unchecked")
        List<String> items = (List<String>) req.getOrDefault("items", List.of("TX-1", "TX-2", "TX-3"));
        int demand = ((Number) req.getOrDefault("demand", 2)).intValue();
        return service.deliverWithBackpressure(items, demand);
    }

    @GetMapping("/advise")
    public Map<String, String> advise(@RequestParam(defaultValue = "core-crud") String workload) {
        return Map.of("workload", workload, "recommended", service.recommendStack(workload));
    }
}
