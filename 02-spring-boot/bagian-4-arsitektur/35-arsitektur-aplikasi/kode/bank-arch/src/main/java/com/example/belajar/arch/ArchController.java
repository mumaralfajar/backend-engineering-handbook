package com.example.belajar.arch;

import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/v1/arch")
public class ArchController {
    private final PostingPorts.Iso8583AtmAclAdapter atmAdapter;

    public ArchController(PostingPorts.Iso8583AtmAclAdapter atmAdapter) {
        this.atmAdapter = atmAdapter;
    }

    public record IsoAtmRequest(String de3, String de4, String de102) {}

    @PostMapping("/atm-acl/withdraw")
    public PostingPorts.WithdrawOutcome withdrawFromAtm(@RequestBody IsoAtmRequest req) {
        return atmAdapter.handleIso0200(req.de3(), req.de4(), req.de102());
    }

    @Configuration
    static class ArchWiring {
        @Bean
        PostingPorts.LedgerAccountPort ledgerAccountPort() {
            return new PostingPorts.InMemoryLedgerPort();
        }

        @Bean
        WithdrawCashUseCase withdrawCashUseCase(PostingPorts.LedgerAccountPort port) {
            return new WithdrawCashUseCase(port);
        }

        @Bean
        PostingPorts.Iso8583AtmAclAdapter iso8583AtmAclAdapter(WithdrawCashUseCase uc) {
            return new PostingPorts.Iso8583AtmAclAdapter(uc);
        }
    }
}
