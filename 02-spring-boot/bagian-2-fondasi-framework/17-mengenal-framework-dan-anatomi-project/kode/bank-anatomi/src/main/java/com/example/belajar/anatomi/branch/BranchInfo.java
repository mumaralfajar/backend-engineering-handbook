// File: bank-anatomi/src/main/java/com/example/belajar/anatomi/branch/BranchInfo.java
package com.example.belajar.anatomi.branch;

public record BranchInfo(
        String branchCode,
        String city,
        String timeZone
) {
}
