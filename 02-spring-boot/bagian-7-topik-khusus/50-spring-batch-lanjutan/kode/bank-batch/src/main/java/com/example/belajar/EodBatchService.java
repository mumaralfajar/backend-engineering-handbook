package com.example.belajar;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;
import org.springframework.stereotype.Service;

@Service
public class EodBatchService {

    public record AccountItem(String accountNo, String branchCode, BigDecimal balance, BigDecimal accruedInterest) {}

    private final Map<String, List<String>> completedStepsByDate = new ConcurrentHashMap<>();
    private final Map<String, Integer> stepExecutionCount = new ConcurrentHashMap<>();

    public Map<String, Object> runEodJob(
            LocalDate businessDate,
            List<AccountItem> accounts,
            BigDecimal glSavings2100,
            BigDecimal glAccrued2110,
            boolean simulateCrashAtCapitalize) {
        String dateKey = businessDate.toString();
        List<String> completed = completedStepsByDate.computeIfAbsent(dateKey, k -> new ArrayList<>());

        if (!completed.contains("AKRUAL")) {
            stepExecutionCount.merge(dateKey + ":AKRUAL", 1, Integer::sum);
            // Chunk 500
            int chunks = (int) Math.ceil(accounts.size() / 500.0);
            completed.add("AKRUAL");
            if (simulateCrashAtCapitalize) {
                return Map.of(
                        "status", "FAILED",
                        "failedStep", "KAPITALISASI",
                        "chunksProcessed", chunks,
                        "businessDateAdvanced", false);
            }
        }

        if (!completed.contains("KAPITALISASI")) {
            stepExecutionCount.merge(dateKey + ":KAPITALISASI", 1, Integer::sum);
            // Partitioning per cabang
            Map<String, List<AccountItem>> partitions = new HashMap<>();
            for (AccountItem item : accounts) {
                partitions.computeIfAbsent(item.branchCode(), k -> new ArrayList<>()).add(item);
            }
            completed.add("KAPITALISASI");
        }

        BigDecimal sumSubledger = accounts.stream()
                .map(AccountItem::balance)
                .reduce(BigDecimal.ZERO, BigDecimal::add);
        BigDecimal sumAccruedRounded = accounts.stream()
                .map(AccountItem::accruedInterest)
                .reduce(BigDecimal.ZERO, BigDecimal::add)
                .setScale(2, RoundingMode.DOWN);

        boolean glMatched = sumSubledger.compareTo(glSavings2100) == 0
                && sumAccruedRounded.compareTo(glAccrued2110) == 0;

        if (!glMatched) {
            return Map.of(
                    "status", "COMPLETED_WITH_EXCEPTIONS",
                    "businessDate", businessDate.toString(),
                    "businessDateAdvanced", false,
                    "akrualRuns", stepExecutionCount.getOrDefault(dateKey + ":AKRUAL", 0));
        }

        completed.add("REKONSILIASI");
        return Map.of(
                "status", "COMPLETED",
                "businessDate", businessDate.plusDays(1).toString(),
                "businessDateAdvanced", true,
                "akrualRuns", stepExecutionCount.getOrDefault(dateKey + ":AKRUAL", 0));
    }
}
