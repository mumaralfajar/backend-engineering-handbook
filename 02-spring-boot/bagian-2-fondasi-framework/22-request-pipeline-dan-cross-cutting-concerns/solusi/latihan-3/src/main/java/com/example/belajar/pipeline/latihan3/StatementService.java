package com.example.belajar.pipeline.latihan3;

import org.springframework.stereotype.Service;

@Service
public class StatementService {

    private final Journal journal;

    public StatementService(Journal journal) {
        this.journal = journal;
    }

    @Traced
    public String generate(String accountNumber) {
        journal.add("generate " + accountNumber);
        return "statement-" + accountNumber;
    }
}
