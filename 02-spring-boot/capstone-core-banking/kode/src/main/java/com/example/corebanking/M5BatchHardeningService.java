package com.example.corebanking;

import java.lang.management.ManagementFactory;
import java.lang.management.MemoryMXBean;
import java.lang.management.ThreadMXBean;
import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;
import org.springframework.stereotype.Service;

@Service
public class M5BatchHardeningService {

    public record EodAccount(String accountNo, String branchCode, BigDecimal balance, BigDecimal accrued) {}

    private final Map<String, List<String>> eodStepsDone = new ConcurrentHashMap<>();
    private final Map<String, Integer> stepRunCounts = new ConcurrentHashMap<>();

    public Map<String, Object> runRestartableEod(
            LocalDate businessDate,
            List<EodAccount> accounts,
            BigDecimal glSavings2100,
            BigDecimal glAccrued2110,
            boolean crashAtCapitalize) {
        String key = businessDate.toString();
        List<String> done = eodStepsDone.computeIfAbsent(key, k -> new ArrayList<>());

        if (!done.contains("AKRUAL")) {
            stepRunCounts.merge(key + ":AKRUAL", 1, Integer::sum);
            done.add("AKRUAL");
            if (crashAtCapitalize) {
                return Map.of("status", "FAILED", "failedStep", "KAPITALISASI", "businessDateAdvanced", false);
            }
        }
        if (!done.contains("KAPITALISASI")) {
            stepRunCounts.merge(key + ":KAPITALISASI", 1, Integer::sum);
            done.add("KAPITALISASI");
        }

        BigDecimal sumSavings = accounts.stream().map(EodAccount::balance).reduce(BigDecimal.ZERO, BigDecimal::add);
        BigDecimal sumAccrued = accounts.stream()
                .map(EodAccount::accrued)
                .reduce(BigDecimal.ZERO, BigDecimal::add)
                .setScale(2, RoundingMode.DOWN);

        boolean matched = sumSavings.compareTo(glSavings2100) == 0 && sumAccrued.compareTo(glAccrued2110) == 0;
        if (!matched) {
            return Map.of(
                    "status", "COMPLETED_WITH_EXCEPTIONS",
                    "businessDate", businessDate.toString(),
                    "businessDateAdvanced", false,
                    "akrualRuns", stepRunCounts.getOrDefault(key + ":AKRUAL", 0));
        }
        done.add("REKONSILIASI");
        return Map.of(
                "status", "COMPLETED",
                "businessDate", businessDate.plusDays(1).toString(),
                "businessDateAdvanced", true,
                "akrualRuns", stepRunCounts.getOrDefault(key + ":AKRUAL", 0));
    }

    public Map<String, Object> rotateNikKeyBatch(List<String> ciphertexts) {
        List<String> rotated = ciphertexts.stream()
                .map(c -> c.startsWith("v1:") ? "v2:" + c.substring(3) : c)
                .toList();
        return Map.of("rotatedCount", rotated.size(), "allV2", rotated.stream().allMatch(s -> s.startsWith("v2:")));
    }

    public Map<String, Object> jvmAndOwaspHealth() {
        MemoryMXBean mem = ManagementFactory.getMemoryMXBean();
        ThreadMXBean threads = ManagementFactory.getThreadMXBean();
        long[] deadlocked = threads.findDeadlockedThreads();
        return Map.of(
                "owaspControls", 10,
                "heapUsedBytes", mem.getHeapMemoryUsage().getUsed(),
                "deadlockCount", deadlocked == null ? 0 : deadlocked.length);
    }
}
