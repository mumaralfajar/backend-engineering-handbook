package com.example.belajar.pipeline.latihan4;

import java.util.ArrayList;
import java.util.List;
import java.util.concurrent.ExecutionException;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import org.springframework.web.client.RestClient;

public class BalanceGateway {

    private final RestClient restClient;

    public BalanceGateway(String baseUrl) {
        this.restClient = RestClient.builder()
                .baseUrl(baseUrl)
                .requestInterceptor(new CorrelationIdClientInterceptor())
                .build();
    }

    /** Memanggil service saldo secara paralel, satu virtual thread per rekening. */
    public List<String> fetchAll(List<String> accountNumbers) throws InterruptedException, ExecutionException {
        try (var executor = Executors.newVirtualThreadPerTaskExecutor()) {
            List<Future<String>> futures = accountNumbers.stream()
                    // wrap() harus dipanggil di thread pemanggil, saat MDC masih ada.
                    .map(account -> executor.submit(MdcPropagation.wrap(() -> fetch(account))))
                    .toList();
            List<String> results = new ArrayList<>();
            for (Future<String> future : futures) {
                results.add(future.get());
            }
            return results;
        }
    }

    private String fetch(String accountNumber) {
        return restClient.get()
                .uri("/balances/{accountNumber}", accountNumber)
                .retrieve()
                .body(String.class);
    }
}
