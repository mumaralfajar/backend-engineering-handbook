package com.example.belajar.pipeline.domain;

import com.example.belajar.pipeline.domain.TransferDtos.TransferReceipt;
import com.example.belajar.pipeline.domain.TransferDtos.TransferRequest;
import java.util.List;
import org.springframework.stereotype.Service;

// Bean terpisah agar setiap panggilan transfer() melewati proxy dan ikut diaudit.
@Service
public class TransferBatchService {

    private final TransferService transferService;

    public TransferBatchService(TransferService transferService) {
        this.transferService = transferService;
    }

    public List<TransferReceipt> transferAll(List<TransferRequest> requests) {
        return requests.stream().map(transferService::transfer).toList();
    }
}
