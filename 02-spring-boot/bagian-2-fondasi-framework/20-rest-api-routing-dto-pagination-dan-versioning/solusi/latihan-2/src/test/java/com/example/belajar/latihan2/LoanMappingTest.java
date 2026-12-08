package com.example.belajar.latihan2;

import static org.assertj.core.api.Assertions.assertThat;

import com.example.belajar.latihan2.LoanMapping.LoanEntity;
import com.example.belajar.latihan2.LoanMapping.LoanPublicDto;
import com.fasterxml.jackson.annotation.JsonInclude;
import java.math.BigDecimal;
import java.time.Instant;
import org.junit.jupiter.api.Test;
import tools.jackson.databind.json.JsonMapper;

class LoanMappingTest {

    @Test
    void jackson3JsonMapper_MenyembunyikanFieldInternalDanNullMemo() {
        JsonMapper mapper = JsonMapper.builder()
                .changeDefaultPropertyInclusion(incl -> incl.withValueInclusion(JsonInclude.Include.NON_NULL))
                .build();

        LoanEntity entity = new LoanEntity(
                "LN-2026-009",
                new BigDecimal("25000000.00"),
                new BigDecimal("0.045"),
                "CATATAN KOMITE KREDIT",
                null,
                Instant.parse("2026-12-08T10:00:00Z")
        );

        LoanPublicDto dto = LoanMapping.toPublicDto(entity);
        String json = mapper.writeValueAsString(dto);

        assertThat(json).contains("LN-2026-009");
        assertThat(json).contains("2026-12-08T10:00:00Z");
        assertThat(json).doesNotContain("internalCreditNote");
        assertThat(json).doesNotContain("costOfFundRate");
        assertThat(json).doesNotContain("customerMemo");
    }
}
