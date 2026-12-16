package com.example.belajar.testing;

import org.springframework.http.HttpStatus;
import org.springframework.http.ProblemDetail;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.util.Map;

@RestController
@RequestMapping("/api/v1/accounts")
public class KenariAccountController {
    private final KenariAccountService accountService;

    public KenariAccountController(KenariAccountService accountService) {
        this.accountService = accountService;
    }

    public record ValidateAccountRequest(String accountNumber) {}

    @PostMapping("/validate")
    public Map<String, Object> validate(@RequestBody ValidateAccountRequest body) {
        boolean valid = accountService.isValidLuhnAccount(body.accountNumber());
        return Map.of("accountNumber", body.accountNumber(), "luhnValid", valid);
    }

    @GetMapping("/{accountNumber}")
    public ResponseEntity<KenariAccountRepository.AccountRecord> getAccount(@PathVariable String accountNumber) {
        return accountService.findAccount(accountNumber)
                .map(ResponseEntity::ok)
                .orElseGet(() -> ResponseEntity.notFound().build());
    }

    @ExceptionHandler(IllegalArgumentException.class)
    @ResponseStatus(HttpStatus.BAD_REQUEST)
    public ProblemDetail handleInvalid(IllegalArgumentException ex) {
        ProblemDetail pd = ProblemDetail.forStatusAndDetail(HttpStatus.BAD_REQUEST, ex.getMessage());
        pd.setTitle("Permintaan tidak valid");
        return pd;
    }
}
