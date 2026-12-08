package com.example.belajar.latihan1;

import java.math.BigDecimal;
import java.net.URI;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.atomic.AtomicLong;
import org.springframework.boot.autoconfigure.SpringBootApplication;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.servlet.support.ServletUriComponentsBuilder;

@SpringBootApplication
public class AccountApiApp {
}

@RestController
@RequestMapping("/api/accounts")
class AccountController {

    record CreateAccountRequest(String ownerName, BigDecimal initialDepositIdr) {
    }

    record AccountResponse(long id, String ownerName, BigDecimal balanceIdr, String tier) {
    }

    private final Map<Long, AccountResponse> store = new ConcurrentHashMap<>();
    private final AtomicLong seq = new AtomicLong(100);

    @PostMapping
    ResponseEntity<AccountResponse> open(@RequestBody CreateAccountRequest req) {
        long id = seq.incrementAndGet();
        AccountResponse created = new AccountResponse(id, req.ownerName(), req.initialDepositIdr(), "REGULAR");
        store.put(id, created);
        URI location = ServletUriComponentsBuilder.fromCurrentRequest()
                .path("/{id}")
                .buildAndExpand(id)
                .toUri();
        return ResponseEntity.created(location).header("X-Bank-Branch", "PUSAT-01").body(created);
    }

    @GetMapping("/{accountId}")
    ResponseEntity<AccountResponse> find(
            @PathVariable long accountId,
            @RequestParam(defaultValue = "false") boolean includeMaskedTier
    ) {
        AccountResponse found = store.get(accountId);
        if (found == null) {
            return ResponseEntity.notFound().build();
        }
        if (includeMaskedTier) {
            return ResponseEntity.ok(new AccountResponse(found.id(), found.ownerName(), found.balanceIdr(), "***"));
        }
        return ResponseEntity.ok(found);
    }
}
