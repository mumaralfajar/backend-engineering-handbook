package com.example.belajar.pipeline.latihan3;

import java.util.List;
import org.springframework.stereotype.Service;

// Loop dipindah ke bean lain sehingga generate() selalu dipanggil lewat proxy.
@Service
public class StatementBatchService {

    private final StatementService statementService;

    public StatementBatchService(StatementService statementService) {
        this.statementService = statementService;
    }

    public List<String> generateAll(List<String> accountNumbers) {
        return accountNumbers.stream().map(statementService::generate).toList();
    }
}
