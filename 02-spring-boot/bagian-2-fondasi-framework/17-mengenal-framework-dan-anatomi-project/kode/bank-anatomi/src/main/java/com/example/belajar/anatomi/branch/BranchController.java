// File: bank-anatomi/src/main/java/com/example/belajar/anatomi/branch/BranchController.java
package com.example.belajar.anatomi.branch;

import java.util.List;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/v1/branches")
public class BranchController {

    private static final List<BranchInfo> BRANCHES = List.of(
            new BranchInfo("901", "Jakarta", "Asia/Jakarta"),
            new BranchInfo("902", "Makassar", "Asia/Makassar"),
            new BranchInfo("903", "Jayapura", "Asia/Jayapura")
    );

    @GetMapping
    public List<BranchInfo> daftarCabang() {
        return BRANCHES;
    }
}
