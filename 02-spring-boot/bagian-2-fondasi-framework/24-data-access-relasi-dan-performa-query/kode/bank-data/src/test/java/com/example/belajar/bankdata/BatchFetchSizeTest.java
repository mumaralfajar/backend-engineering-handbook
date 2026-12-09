// File: kode/bank-data/src/test/java/com/example/belajar/bankdata/BatchFetchSizeTest.java
package com.example.belajar.bankdata;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;

import com.example.belajar.bankdata.repository.AccountRepository;
import java.sql.SQLException;
import org.junit.jupiter.api.AfterAll;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.context.annotation.Import;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.transaction.support.TransactionTemplate;

@SpringBootTest(properties = "spring.jpa.properties.hibernate.default_batch_fetch_size=4")
@Import(SqlRecorder.class)
class BatchFetchSizeTest {

    private static final String SCHEMA = PostgresSchemaSupport.newSchemaName();

    @DynamicPropertySource
    static void configureProperties(DynamicPropertyRegistry registry) {
        PostgresSchemaSupport.registerDatasource(registry, SCHEMA);
    }

    @AfterAll
    static void cleanupSchema() throws SQLException {
        PostgresSchemaSupport.dropSchema(SCHEMA);
    }

    @Autowired private SqlRecorder sql;
    @Autowired private TransactionTemplate transaction;
    @Autowired private AccountRepository accounts;
    @Autowired private JdbcClient jdbc;

    @Test
    void defaultBatchFetchSizeMengubahNQueryMenjadiNDibagiUkuranBatch() {
        BankFixtures.branch(jdbc, 1L, "Asia/Jakarta");
        for (int n = 1; n <= 10; n++) {
            BankFixtures.customerWithAccount(jdbc, 1L, n);
        }
        sql.clear();

        transaction.executeWithoutResult(status ->
                accounts.findByBranchIdOrderByAccountNumber(1L).forEach(a -> a.getCustomer().getFullName()));

        // 1 query rekening + ceil(10 / 4) = 3 query nasabah.
        assertEquals(4, sql.count(), sql.statements()::toString);
        assertTrue(sql.statements().get(1).contains("= any (?)"), sql.statements().get(1));
    }
}
