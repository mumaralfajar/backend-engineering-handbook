// File: bank-config/src/main/java/com/example/belajar/configdemo/api/ConfigDemoController.java
package com.example.belajar.configdemo.api;

import com.example.belajar.configdemo.props.BankGatewayProperties;
import com.example.belajar.configdemo.props.BankTransferProperties;
import com.example.belajar.configdemo.service.TransferQuoteService;
import com.example.belajar.configdemo.service.TransferQuoteService.TransferQuote;
import java.math.BigDecimal;
import org.springframework.core.env.Environment;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/v1/config")
public class ConfigDemoController {

    private final BankTransferProperties transferProps;
    private final BankGatewayProperties gatewayProps;
    private final TransferQuoteService quoteService;
    private final Environment environment;

    public ConfigDemoController(
            BankTransferProperties transferProps,
            BankGatewayProperties gatewayProps,
            TransferQuoteService quoteService,
            Environment environment
    ) {
        this.transferProps = transferProps;
        this.gatewayProps = gatewayProps;
        this.quoteService = quoteService;
        this.environment = environment;
    }

    @GetMapping("/summary")
    public ConfigSummary getSummary() {
        return new ConfigSummary(
                environment.getActiveProfiles(),
                transferProps.currency(),
                transferProps.minTransferIdr(),
                transferProps.maxDailyLimitIdr(),
                transferProps.fee().flatIdr(),
                gatewayProps.endpointUrl(),
                gatewayProps.timeoutMs(),
                gatewayProps.hasConfiguredApiKey()
        );
    }

    @GetMapping("/quote")
    public ResponseEntity<Object> calculateQuote(@RequestParam BigDecimal amountIdr) {
        try {
            TransferQuote quote = quoteService.calculateQuote(amountIdr);
            return ResponseEntity.ok(quote);
        } catch (IllegalArgumentException ex) {
            return ResponseEntity.badRequest().body(new ErrorBody(ex.getMessage()));
        }
    }

    public record ConfigSummary(
            String[] activeProfiles,
            String currency,
            BigDecimal minTransferIdr,
            BigDecimal maxDailyLimitIdr,
            BigDecimal flatFeeIdr,
            String gatewayEndpoint,
            int timeoutMs,
            boolean hasApiKey
    ) {
    }

    public record ErrorBody(String error) {
    }
}
