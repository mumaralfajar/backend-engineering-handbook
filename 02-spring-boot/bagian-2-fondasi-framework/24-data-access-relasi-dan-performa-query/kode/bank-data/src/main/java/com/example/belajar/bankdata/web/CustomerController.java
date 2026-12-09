// File: kode/bank-data/src/main/java/com/example/belajar/bankdata/web/CustomerController.java
package com.example.belajar.bankdata.web;

import com.example.belajar.bankdata.service.BankingQueryService;
import jakarta.validation.constraints.Pattern;
import org.springframework.http.MediaType;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping(path = "/api/v1/customers", produces = MediaType.APPLICATION_JSON_VALUE + ";charset=UTF-8")
public class CustomerController {

    private final BankingQueryService queryService;

    public CustomerController(BankingQueryService queryService) {
        this.queryService = queryService;
    }

    @GetMapping("/{cifNumber}")
    public CustomerDetailResponse detail(@PathVariable @Pattern(regexp = "CIF-[0-9]{8}") String cifNumber) {
        return queryService.customerDetail(cifNumber);
    }
}
