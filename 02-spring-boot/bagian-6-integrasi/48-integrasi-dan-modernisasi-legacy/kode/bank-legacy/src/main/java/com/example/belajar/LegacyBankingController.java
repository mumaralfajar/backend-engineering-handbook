package com.example.belajar;

import java.math.BigDecimal;
import java.util.List;
import java.util.Map;
import org.springframework.http.MediaType;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/legacy")
public class LegacyBankingController {

    private final LegacyBankingAclService service;

    public LegacyBankingController(LegacyBankingAclService service) {
        this.service = service;
    }

    @PostMapping("/iso8583")
    public Map<String, Object> iso8583(@RequestBody Map<String, Object> req) {
        return service.processIso8583(
                String.valueOf(req.get("mti")),
                String.valueOf(req.getOrDefault("processingCode", "")),
                String.valueOf(req.get("pan")),
                ((Number) req.getOrDefault("amountIdr", 0)).longValue(),
                String.valueOf(req.get("stan")),
                Boolean.TRUE.equals(req.get("pinValid")));
    }

    @PostMapping(value = "/soap/balance", consumes = MediaType.APPLICATION_XML_VALUE, produces = MediaType.APPLICATION_XML_VALUE)
    public String soapBalance(@RequestBody String soapXml) {
        return service.handleSoapBalanceInquiry(soapXml);
    }

    @PostMapping("/sftp/reconcile")
    public Map<String, Object> reconcile(@RequestBody Map<String, Object> req) {
        @SuppressWarnings("unchecked")
        Map<String, Object> rawInternal = (Map<String, Object>) req.get("internal");
        Map<String, BigDecimal> internal = new java.util.HashMap<>();
        rawInternal.forEach((k, v) -> internal.put(k, new BigDecimal(String.valueOf(v))));
        @SuppressWarnings("unchecked")
        List<String> csvLines = (List<String>) req.get("csvLines");
        return service.reconcileSftpCsv(internal, csvLines);
    }

    @GetMapping("/strangler/{branchCode}")
    public Map<String, String> strangler(@PathVariable String branchCode) {
        return Map.of("branchCode", branchCode, "target", service.resolveStranglerRoute(branchCode));
    }
}
