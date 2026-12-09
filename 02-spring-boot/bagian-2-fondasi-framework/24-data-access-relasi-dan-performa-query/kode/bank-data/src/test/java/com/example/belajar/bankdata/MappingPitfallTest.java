// File: kode/bank-data/src/test/java/com/example/belajar/bankdata/MappingPitfallTest.java
package com.example.belajar.bankdata;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;

import com.example.belajar.mappingprobe.EagerAccount;
import com.example.belajar.mappingprobe.ProjectionProbeRepository;
import jakarta.persistence.EntityManager;
import java.sql.SQLException;
import java.util.UUID;
import org.junit.jupiter.api.AfterAll;
import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.TestInstance;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.persistence.autoconfigure.EntityScan;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.context.annotation.Import;
import org.springframework.data.jpa.repository.config.EnableJpaRepositories;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.transaction.support.TransactionTemplate;

@SpringBootTest
@Import(SqlRecorder.class)
@EntityScan(basePackages = {"com.example.belajar.bankdata.domain", "com.example.belajar.mappingprobe"})
@EnableJpaRepositories(basePackages = {"com.example.belajar.bankdata.repository", "com.example.belajar.mappingprobe"})
@TestInstance(TestInstance.Lifecycle.PER_CLASS)
class MappingPitfallTest {

    private static final String SCHEMA = PostgresSchemaSupport.newSchemaName();
    private static final int ACCOUNTS = 5;

    @DynamicPropertySource
    static void configureProperties(DynamicPropertyRegistry registry) {
        PostgresSchemaSupport.registerDatasource(registry, SCHEMA);
    }

    @Autowired private SqlRecorder sql;
    @Autowired private TransactionTemplate transaction;
    @Autowired private EntityManager entityManager;
    @Autowired private ProjectionProbeRepository projections;
    @Autowired private JdbcClient jdbc;

    private UUID firstAccountId;

    @BeforeAll
    void insertFixtures() {
        BankFixtures.branch(jdbc, 1L, "Asia/Jakarta");
        firstAccountId = BankFixtures.customerWithAccount(jdbc, 1L, 1);
        for (int n = 2; n <= ACCOUNTS; n++) {
            BankFixtures.customerWithAccount(jdbc, 1L, n);
        }
    }

    @AfterAll
    static void cleanupSchema() throws SQLException {
        PostgresSchemaSupport.dropSchema(SCHEMA);
    }

    @BeforeEach
    void resetRecorder() {
        sql.clear();
    }

    @Test
    void manyToOneEagerLewatJpqlTetapNPlusSatuWalauRelasinyaTidakDisentuh() {
        transaction.executeWithoutResult(status -> entityManager
                .createQuery("SELECT a FROM EagerAccount a", EagerAccount.class)
                .getResultList());

        assertEquals(1 + ACCOUNTS, sql.count(), sql.statements()::toString);
    }

    @Test
    void manyToOneEagerLewatFindMemakaiJoin() {
        transaction.executeWithoutResult(status -> entityManager.find(EagerAccount.class, firstAccountId));

        assertEquals(1, sql.count());
        assertTrue(sql.statements().getFirst().contains("left join"));
    }

    @Test
    void manyToManyBertipeListMenghapusSemuaBarisLaluMenyisipkanUlang() {
        transaction.executeWithoutResult(status -> {
            EagerAccount account = entityManager.find(EagerAccount.class, firstAccountId);
            account.getServices().size();
            sql.clear();

            account.getServices().removeIf(service -> service.getCode().equals("E_STATEMENT"));
            entityManager.flush();
            status.setRollbackOnly();
        });

        assertEquals(2, sql.count(), sql.statements()::toString);
        assertTrue(sql.statements().get(0).endsWith("where account_id=?"), sql.statements().get(0));
        assertTrue(sql.statements().get(1).startsWith("insert into"));
    }

    @Test
    void nestedProjectionMemilihSeluruhKolomEntityBersarang() {
        transaction.executeWithoutResult(status -> projections
                .findNestedByAccountNumber(BankFixtures.accountNumber(1))
                .forEach(view -> view.getCustomer().getFullName()));

        assertEquals(1, sql.count());
        String select = sql.statements().getFirst();
        assertTrue(select.contains(".nik") && select.contains("kyc_status"), select);
    }

    @Test
    void openProjectionMemuatSeluruhKolomEntity() {
        transaction.executeWithoutResult(status -> projections
                .findOpenByAccountNumber(BankFixtures.accountNumber(1))
                .forEach(ProjectionProbeRepository.OpenView::getLabel));

        String select = sql.statements().getFirst();
        assertTrue(select.contains("balance") && select.contains("daily_transfer_limit"), select);
    }
}
