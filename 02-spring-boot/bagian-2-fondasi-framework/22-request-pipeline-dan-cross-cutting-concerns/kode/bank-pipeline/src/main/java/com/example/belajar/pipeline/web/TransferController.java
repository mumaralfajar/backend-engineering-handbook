package com.example.belajar.pipeline.web;

import com.example.belajar.pipeline.domain.TransferBatchService;
import com.example.belajar.pipeline.domain.TransferDtos.BatchRequest;
import com.example.belajar.pipeline.domain.TransferDtos.TransferReceipt;
import com.example.belajar.pipeline.domain.TransferDtos.TransferRequest;
import com.example.belajar.pipeline.domain.TransferService;
import jakarta.validation.Valid;
import java.net.URI;
import java.util.List;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/v1/transfers")
public class TransferController {

    private final TransferService transferService;
    private final TransferBatchService batchService;

    public TransferController(TransferService transferService, TransferBatchService batchService) {
        this.transferService = transferService;
        this.batchService = batchService;
    }

    @PostMapping
    @OperationName("transfer.create")
    public ResponseEntity<TransferReceipt> create(@Valid @RequestBody TransferRequest request) {
        TransferReceipt receipt = transferService.transfer(request);
        return ResponseEntity
                .created(URI.create("/api/v1/transfers/" + receipt.referenceId()))
                .body(receipt);
    }

    @PostMapping("/batch")
    @OperationName("transfer.batch")
    public List<TransferReceipt> batch(@Valid @RequestBody BatchRequest request) {
        return batchService.transferAll(request.items());
    }
}
