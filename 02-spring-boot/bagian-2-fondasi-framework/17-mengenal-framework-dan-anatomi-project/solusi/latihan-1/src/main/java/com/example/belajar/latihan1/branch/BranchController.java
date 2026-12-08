package com.example.belajar.latihan1.branch;

import java.util.List;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/v1/branches")
public class BranchController {

    private static final List<BranchRecord> ALL = List.of(
            new BranchRecord("901", "Jakarta", "Asia/Jakarta"),
            new BranchRecord("902", "Makassar", "Asia/Makassar"),
            new BranchRecord("903", "Jayapura", "Asia/Jayapura")
    );

    @GetMapping
    public List<BranchRecord> findByTimeZone(@RequestParam(required = false) String timeZone) {
        if (timeZone == null || timeZone.isBlank()) {
            return ALL;
        }
        return ALL.stream()
                .filter(b -> b.timeZone().equalsIgnoreCase(timeZone.trim()))
                .toList();
    }
}
