package com.example.corebanking;

import java.math.BigDecimal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/v1")
public class CoreBankingController {
    private final CoreBankingService service;

    CoreBankingController(CoreBankingService service) {
        this.service = service;
    }

    public record AmountRequest(String accountNo, BigDecimal amount) {}
    public record TransferRequest(String fromAccountNo, String toAccountNo, BigDecimal amount) {}

    @PostMapping("/deposits")
    public CoreBankingService.TxResult deposit(
        @RequestHeader(value = "X-User-Id", required = false) String userId, // TODO M2: ganti dengan JWT
        @RequestBody AmountRequest req
    ) {
        return service.deposit(req.accountNo(), req.amount());
    }

    @PostMapping("/withdrawals")
    public CoreBankingService.TxResult withdraw(@RequestBody AmountRequest req) {
        return service.withdraw(req.accountNo(), req.amount());
    }

    @PostMapping("/transfers")
    public CoreBankingService.TxResult transfer(
        @RequestHeader(value = "Idempotency-Key", required = false) String idempotencyKey,
        @RequestBody TransferRequest req
    ) {
        return service.transfer(idempotencyKey, req.fromAccountNo(), req.toAccountNo(), req.amount());
    }

    @GetMapping("/ledger/trial-balance")
    public BigDecimal trialBalance() {
        return service.trialBalanceDiff();
    }
}
