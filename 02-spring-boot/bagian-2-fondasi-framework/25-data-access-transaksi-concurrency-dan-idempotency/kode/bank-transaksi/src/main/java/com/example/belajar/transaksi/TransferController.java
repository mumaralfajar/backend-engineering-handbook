package com.example.belajar.transaksi;

import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/v1/transfers")
public class TransferController {
    private final TransferService transferService;

    public TransferController(TransferService transferService) {
        this.transferService = transferService;
    }

    @PostMapping
    public TransferService.TransferResponse createTransfer(
        @RequestHeader(value = "Idempotency-Key", required = false) String idempotencyKey,
        @RequestBody TransferService.TransferRequest request
    ) {
        return transferService.transfer(idempotencyKey, request);
    }
}
