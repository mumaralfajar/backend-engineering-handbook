package com.example.belajar;

import java.math.BigDecimal;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.concurrent.ConcurrentHashMap;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import org.springframework.stereotype.Service;

@Service
public class LegacyBankingAclService {

    private final Map<String, Long> panBalances = new ConcurrentHashMap<>(Map.of(
            "6274120000001234", 2_000_000L));
    private final Map<String, Long> debitedByStan = new ConcurrentHashMap<>();
    private final Set<String> reversedStans = ConcurrentHashMap.newKeySet();
    private final Set<String> canaryBranches = new HashSet<>(Set.of("CAB-BDG-01"));

    public Map<String, Object> processIso8583(
            String mti,
            String processingCode,
            String pan,
            long amountIdr,
            String stan,
            boolean pinValid) {
        String maskedPan = maskPan(pan);
        if ("0420".equals(mti)) {
            if (reversedStans.add(stan)) {
                Long debited = debitedByStan.getOrDefault(stan, 0L);
                if (debited > 0) {
                    panBalances.merge(pan, debited, Long::sum);
                }
            }
            return Map.of(
                    "mti", "0430",
                    "de2Masked", maskedPan,
                    "de11Stan", stan,
                    "de39", "00",
                    "pinLogged", false);
        }

        if (!pinValid) {
            return Map.of("mti", "0210", "de2Masked", maskedPan, "de11Stan", stan, "de39", "55", "pinLogged", false);
        }
        if ("311000".equals(processingCode)) {
            long bal = panBalances.getOrDefault(pan, 0L);
            return Map.of("mti", "0210", "de2Masked", maskedPan, "de39", "00", "balanceIdr", bal, "pinLogged", false);
        }
        if ("011000".equals(processingCode)) {
            if (amountIdr > 2_500_000L) {
                return Map.of("mti", "0210", "de2Masked", maskedPan, "de39", "61", "pinLogged", false);
            }
            long current = panBalances.getOrDefault(pan, 0L);
            if (current < amountIdr) {
                return Map.of("mti", "0210", "de2Masked", maskedPan, "de39", "51", "pinLogged", false);
            }
            panBalances.put(pan, current - amountIdr);
            debitedByStan.put(stan, amountIdr);
            return Map.of("mti", "0210", "de2Masked", maskedPan, "de11Stan", stan, "de39", "00", "pinLogged", false);
        }
        return Map.of("mti", "0210", "de2Masked", maskedPan, "de39", "12", "pinLogged", false);
    }

    public static String maskPan(String pan) {
        if (pan == null || pan.length() < 10) {
            return "****";
        }
        return pan.substring(0, 6) + "*".repeat(pan.length() - 10) + pan.substring(pan.length() - 4);
    }

    public String handleSoapBalanceInquiry(String soapXml) {
        Matcher m = Pattern.compile("<AccountNumber>([^<]+)</AccountNumber>").matcher(soapXml);
        String acc = m.find() ? m.group(1).trim() : "UNKNOWN";
        BigDecimal balance = "1001001".equals(acc) ? new BigDecimal("5000000.00") : BigDecimal.ZERO;
        return """
                <soapenv:Envelope xmlns:soapenv="http://schemas.xmlsoap.org/soap/envelope/">
                  <soapenv:Body>
                    <BalanceInquiryResponse>
                      <AccountNumber>%s</AccountNumber>
                      <AvailableBalance>%s</AvailableBalance>
                    </BalanceInquiryResponse>
                  </soapenv:Body>
                </soapenv:Envelope>
                """.formatted(acc, balance.toPlainString());
    }

    public Map<String, Object> reconcileSftpCsv(
            Map<String, BigDecimal> internalLedger, List<String> sftpCsvLines) {
        Map<String, BigDecimal> sftpMap = new HashMap<>();
        for (String line : sftpCsvLines) {
            if (line.isBlank() || line.startsWith("ref,")) {
                continue;
            }
            String[] parts = line.split(",");
            sftpMap.put(parts[0].trim(), new BigDecimal(parts[1].trim()));
        }
        List<String> mismatches = new ArrayList<>();
        for (var entry : internalLedger.entrySet()) {
            BigDecimal remote = sftpMap.get(entry.getKey());
            if (remote == null || remote.compareTo(entry.getValue()) != 0) {
                mismatches.add(entry.getKey());
            }
        }
        for (String ref : sftpMap.keySet()) {
            if (!internalLedger.containsKey(ref)) {
                mismatches.add(ref);
            }
        }
        return Map.of(
                "matched", mismatches.isEmpty(),
                "status", mismatches.isEmpty() ? "MATCHED" : "COMPLETED_WITH_EXCEPTIONS",
                "mismatches", mismatches);
    }

    public String resolveStranglerRoute(String branchCode) {
        return canaryBranches.contains(branchCode) ? "spring-boot-core" : "legacy-core";
    }
}
