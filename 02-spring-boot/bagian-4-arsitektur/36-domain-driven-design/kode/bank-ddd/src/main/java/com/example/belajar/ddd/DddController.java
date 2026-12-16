package com.example.belajar.ddd;

import com.example.belajar.ddd.BankingAggregates.AccountAggregate;
import com.example.belajar.ddd.BankingAggregates.DebitPostedEvent;
import com.example.belajar.ddd.BankingValueObjects.AccountNumber;
import com.example.belajar.ddd.BankingValueObjects.Money;
import java.math.BigDecimal;
import java.net.URI;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;
import org.springframework.http.HttpStatus;
import org.springframework.http.ProblemDetail;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/ddd")
public class DddController {
    private final Map<String, AccountAggregate> accounts = new ConcurrentHashMap<>();

    public DddController() {
        accounts.put("9010000017", new AccountAggregate(new AccountNumber("9010000017"), Money.idr(15_000_000L)));
        accounts.put("9020000015", new AccountAggregate(new AccountNumber("9020000015"), Money.idr(5_000_000L)));
    }

    public record DebitCommand(BigDecimal amount) {
    }

    public record DebitResponse(String eventId, String accountNumber, BigDecimal remainingBalance) {
    }

    @PostMapping("/accounts/{accountNumber}/debit")
    public DebitResponse debit(@PathVariable String accountNumber, @RequestBody DebitCommand cmd) {
        AccountNumber validNumber = new AccountNumber(accountNumber);
        AccountAggregate aggregate = accounts.get(validNumber.value());
        if (aggregate == null) {
            throw new IllegalArgumentException("Rekening tidak ditemukan: " + validNumber.value());
        }
        DebitPostedEvent event = aggregate.debit(new Money(cmd.amount(), "IDR"));
        return new DebitResponse(event.eventId(), event.accountNumber(), aggregate.balance().amount());
    }

    @ExceptionHandler({IllegalArgumentException.class, IllegalStateException.class})
    public ProblemDetail handleDomainViolation(RuntimeException ex) {
        HttpStatus status = ex instanceof IllegalStateException ? HttpStatus.UNPROCESSABLE_ENTITY : HttpStatus.BAD_REQUEST;
        ProblemDetail detail = ProblemDetail.forStatusAndDetail(status, ex.getMessage());
        detail.setTitle("Pelanggaran Aturan Domain");
        detail.setType(URI.create("https://bank-kenari.local/errors/domain-violation"));
        return detail;
    }
}
