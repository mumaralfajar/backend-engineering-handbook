package com.example.belajar.modulith;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.example.belajar.modulith.account.AccountPublicApi;
import com.example.belajar.modulith.account.internal.AccountLedgerStore;
import com.example.belajar.modulith.transaction.TransactionModuleService;
import java.util.List;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MockMvc;

@SpringBootTest
@AutoConfigureMockMvc
class BankModulithApplicationTests {

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private TransactionModuleService transactionService;

    @Test
    void batasModulBebasPelanggaranInternal() {
        List<String> violations = ModuleBoundaryVerifier.findBoundaryViolations(
                AccountPublicApi.class,
                AccountLedgerStore.class,
                TransactionModuleService.class
        );
        assertThat(violations).isEmpty();
    }

    @Test
    void transferLewatPublicApiMenerbitkanEventDomain() throws Exception {
        mockMvc.perform(post("/api/modulith/transfers")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"fromAccount\":\"9010000017\",\"toAccount\":\"9020000015\",\"amount\":750000}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.remainingSourceBalance").value(9250000))
                .andExpect(jsonPath("$.totalPublishedEvents").value(1));

        assertThat(transactionService.publishedEvents()).hasSize(1);
    }
}
