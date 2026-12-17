package com.example.belajar.cicd;

import java.util.ArrayList;
import java.util.List;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/v1/cicd")
public class SupplyChainGateController {
    public record GateRequest(
            double domainCoveragePct,
            double maxCvssScore,
            boolean hasDocumentedWaiver,
            boolean hasSbom,
            boolean cosignSigned,
            String imageRef
    ) {}

    public record GateResponse(boolean passed, List<String> reasons) {}

    @PostMapping("/evaluate")
    public GateResponse evaluate(@RequestBody GateRequest req) {
        List<String> reasons = new ArrayList<>();
        if (req.domainCoveragePct() < 80.0) {
            reasons.add("Coverage package domain di bawah 80%");
        }
        if (req.maxCvssScore() >= 7.0 && !req.hasDocumentedWaiver()) {
            reasons.add("Ditemukan CVE CVSS >= 7.0 tanpa waiver terdokumentasi");
        }
        if (!req.hasSbom()) {
            reasons.add("SBOM belum dibuat");
        }
        if (!req.cosignSigned()) {
            reasons.add("Image belum ditandatangani dengan cosign");
        }
        if (req.imageRef() == null || !req.imageRef().contains("@sha256:")) {
            reasons.add("Image wajib memakai digest @sha256:");
        }
        return new GateResponse(reasons.isEmpty(), reasons);
    }
}
