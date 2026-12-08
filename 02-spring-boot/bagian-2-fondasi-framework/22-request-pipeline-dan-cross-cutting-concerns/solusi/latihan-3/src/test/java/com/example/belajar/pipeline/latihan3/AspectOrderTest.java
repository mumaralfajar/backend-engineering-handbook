package com.example.belajar.pipeline.latihan3;

import static org.assertj.core.api.Assertions.assertThat;

import java.util.List;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;

@SpringBootTest
class AspectOrderTest {

    @Autowired
    StatementService statementService;
    @Autowired
    StatementBatchService batchService;
    @Autowired
    Journal journal;

    @BeforeEach
    void reset() {
        journal.reset();
    }

    @Test
    void angkaOrderKecilBeradaPalingLuar() {
        statementService.generate("9010000017");

        assertThat(journal.entries()).containsExactly(
                "outer masuk",
                "inner masuk",
                "generate 9010000017",
                "inner keluar",
                "outer keluar");
    }

    @Test
    void setiapItemBatchMelewatiAspect() {
        batchService.generateAll(List.of("9010000017", "9020000015", "9010000017"));

        // Kedua aspect membungkus setiap item, bukan batch secara keseluruhan.
        assertThat(journal.entries()).containsExactly(
                "outer masuk", "inner masuk", "generate 9010000017", "inner keluar", "outer keluar",
                "outer masuk", "inner masuk", "generate 9020000015", "inner keluar", "outer keluar",
                "outer masuk", "inner masuk", "generate 9010000017", "inner keluar", "outer keluar");
    }
}
