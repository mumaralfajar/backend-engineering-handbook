package com.example.belajar;

import java.lang.management.ManagementFactory;
import java.lang.management.MemoryMXBean;
import java.lang.management.ThreadMXBean;
import java.util.ArrayList;
import java.util.Collections;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import org.springframework.stereotype.Service;

@Service
public class JvmDiagnosticsService {

    private final Map<String, String> boundedCache = Collections.synchronizedMap(
            new LinkedHashMap<>(16, 0.75f, true) {
                @Override
                protected boolean removeEldestEntry(Map.Entry<String, String> eldest) {
                    return size() > 100;
                }
            });

    public Map<String, Object> captureJvmSnapshot() {
        MemoryMXBean mem = ManagementFactory.getMemoryMXBean();
        ThreadMXBean threads = ManagementFactory.getThreadMXBean();
        long[] deadlocked = threads.findDeadlockedThreads();
        return Map.of(
                "heapUsedBytes", mem.getHeapMemoryUsage().getUsed(),
                "nonHeapUsedBytes", mem.getNonHeapMemoryUsage().getUsed(),
                "liveThreadCount", threads.getThreadCount(),
                "deadlockCount", deadlocked == null ? 0 : deadlocked.length);
    }

    public Map<String, Object> evaluateGcPauses(List<Double> pauseMsList, double sloMaxMs) {
        if (pauseMsList.isEmpty()) {
            return Map.of("p99Ms", 0.0, "sloBreached", false);
        }
        List<Double> sorted = new ArrayList<>(pauseMsList);
        Collections.sort(sorted);
        int idx = (int) Math.ceil(0.99 * sorted.size()) - 1;
        double p99 = sorted.get(Math.max(0, idx));
        return Map.of("p99Ms", p99, "sloBreached", p99 > sloMaxMs);
    }

    public String suggestJcmd(String symptom) {
        return switch (symptom) {
            case "oom-or-leak" -> "jcmd <pid> GC.heap_dump /var/diag/heap.hprof";
            case "thread-hang" -> "jcmd <pid> Thread.print";
            default -> "jcmd <pid> JFR.start duration=60s filename=/var/diag/rec.jfr";
        };
    }

    public void cachePut(String k, String v) {
        boundedCache.put(k, v);
    }

    public int cacheSize() {
        return boundedCache.size();
    }
}
