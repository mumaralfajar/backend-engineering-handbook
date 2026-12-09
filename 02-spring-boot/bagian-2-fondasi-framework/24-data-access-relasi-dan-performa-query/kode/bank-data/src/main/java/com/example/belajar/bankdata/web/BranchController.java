// File: kode/bank-data/src/main/java/com/example/belajar/bankdata/web/BranchController.java
package com.example.belajar.bankdata.web;

import com.example.belajar.bankdata.repository.BranchActivityRow;
import com.example.belajar.bankdata.repository.ReportSort;
import com.example.belajar.bankdata.repository.SortDirection;
import com.example.belajar.bankdata.service.BankingQueryService;
import com.example.belajar.bankdata.service.DateRange;
import com.example.belajar.bankdata.service.InvalidRequestException;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.Positive;
import java.time.LocalDate;
import java.util.List;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.http.MediaType;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping(path = "/api/v1/branches/{branchId}", produces = MediaType.APPLICATION_JSON_VALUE + ";charset=UTF-8")
public class BranchController {

    private final BankingQueryService queryService;

    public BranchController(BankingQueryService queryService) {
        this.queryService = queryService;
    }

    @GetMapping("/accounts")
    public PageResponse<BranchAccountItem> accounts(
            @PathVariable @Positive long branchId,
            @RequestParam(defaultValue = "0") @Min(0) @Max(10000) int page,
            @RequestParam(defaultValue = "20") @Min(1) @Max(50) int size) {
        return queryService.listActiveAccounts(branchId, page, size);
    }

    @GetMapping("/activity-report")
    public List<BranchActivityRow> activityReport(
            @PathVariable @Positive long branchId,
            @RequestParam @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate from,
            @RequestParam @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate to,
            @RequestParam(defaultValue = "accountNumber") String sort,
            @RequestParam(defaultValue = "asc") String direction,
            @RequestParam(defaultValue = "20") @Min(1) @Max(100) int limit) {
        ReportSort reportSort = ReportSort.fromApiName(sort).orElseThrow(() -> new InvalidRequestException(
                "Parameter sort harus salah satu dari accountNumber, entryCount, totalCredit, totalDebit."));
        SortDirection sortDirection = SortDirection.fromApiName(direction)
                .orElseThrow(() -> new InvalidRequestException("Parameter direction harus asc atau desc."));
        return queryService.branchActivity(branchId, new DateRange(from, to), reportSort, sortDirection, limit);
    }
}
