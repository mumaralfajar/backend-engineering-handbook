package com.example.belajar.ddd;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.example.belajar.ddd.BankingAggregates.EntrySide;
import com.example.belajar.ddd.BankingAggregates.JournalEntryAggregate;
import com.example.belajar.ddd.BankingAggregates.JournalLine;
import com.example.belajar.ddd.BankingValueObjects.AccountNumber;
import com.example.belajar.ddd.BankingValueObjects.Money;
import java.util.List;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MockMvc;

@SpringBootTest
@AutoConfigureMockMvc
class BankDddApplicationTests {

    @Autowired
    private MockMvc mockMvc;

    @Test
    void luhnDanJurnalSeimbangTervalidasiDiDomain() {
        AccountNumber debitAcc = new AccountNumber("9010000017");
        AccountNumber creditAcc = new AccountNumber("9020000015");

        JournalEntryAggregate journal = JournalEntryAggregate.balanced("JRN-001", List.of(
                new JournalLine(debitAcc, EntrySide.DEBIT, Money.idr(250_000L)),
                new JournalLine(creditAcc, EntrySide.CREDIT, Money.idr(250_000L))
        ));
        assertThat(journal.lines()).hasSize(2);

        assertThatThrownBy(() -> new AccountNumber("9010000018"))
                .isInstanceOf(IllegalArgumentException.class)
                .hasMessageContaining("Luhn");
    }

    @Test
    void endpointDebitMenolakPelanggaranLimitHarianDenganProblemDetail() throws Exception {
        mockMvc.perform(post("/api/ddd/accounts/9010000017/debit")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"amount\": 2500000}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.remainingBalance").value(12500000.00));

        mockMvc.perform(post("/api/ddd/accounts/9010000017/debit")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"amount\": 8000000}"))
                .andExpect(status().isUnprocessableEntity())
                .andExpect(jsonPath("$.title").value("Pelanggaran Aturan Domain"));
    }
}
