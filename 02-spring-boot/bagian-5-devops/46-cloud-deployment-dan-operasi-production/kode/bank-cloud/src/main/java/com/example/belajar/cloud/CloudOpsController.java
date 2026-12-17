package com.example.belajar.cloud;

import java.util.Map;
import java.util.Set;
import java.util.concurrent.ConcurrentHashMap;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/v1/cloud")
public class CloudOpsController {
    private final Set<String> eodLocks = ConcurrentHashMap.newKeySet();
    private final Map<String, Boolean> flags = new ConcurrentHashMap<>(Map.of("bifast-v2", true));

    public record SqlCheckRequest(String sql) {}

    @PostMapping("/migrations/check")
    public Map<String, Object> checkMigration(@RequestBody SqlCheckRequest req) {
        boolean destructive = req.sql().matches("(?is).*\\b(DROP\\s+COLUMN|RENAME\\s+COLUMN)\\b.*");
        return Map.of("safe", !destructive);
    }

    @PostMapping("/eod/lock")
    public Map<String, Object> acquireEodLock(@RequestParam String businessDate) {
        boolean acquired = eodLocks.add(businessDate);
        return Map.of("businessDate", businessDate, "acquired", acquired);
    }

    @GetMapping("/dr/check-rpo-rto")
    public Map<String, Object> checkDr(@RequestParam int rpoMinutes, @RequestParam int rtoMinutes) {
        boolean compliant = rpoMinutes <= 15 && rtoMinutes <= 60;
        return Map.of("rpoMinutes", rpoMinutes, "rtoMinutes", rtoMinutes, "compliant", compliant);
    }

    @GetMapping("/flags/{key}")
    public Map<String, Object> getFlag(@PathVariable String key) {
        return Map.of("key", key, "enabled", flags.getOrDefault(key, false));
    }
}
