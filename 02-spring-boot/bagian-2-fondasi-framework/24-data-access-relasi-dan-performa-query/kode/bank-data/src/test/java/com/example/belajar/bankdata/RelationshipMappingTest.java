// File: kode/bank-data/src/test/java/com/example/belajar/bankdata/RelationshipMappingTest.java
package com.example.belajar.bankdata;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

import com.example.belajar.bankdata.domain.Account;
import com.example.belajar.bankdata.domain.AccountEntry;
import com.example.belajar.bankdata.domain.AccountProductType;
import com.example.belajar.bankdata.domain.ContactType;
import com.example.belajar.bankdata.domain.Customer;
import com.example.belajar.bankdata.domain.CustomerContact;
import com.example.belajar.bankdata.domain.CustomerKycStatus;
import com.example.belajar.bankdata.domain.DigitalService;
import com.example.belajar.bankdata.repository.AccountRepository;
import com.example.belajar.bankdata.repository.BranchRepository;
import com.example.belajar.bankdata.repository.CustomerRepository;
import jakarta.persistence.EntityManager;
import jakarta.persistence.FetchType;
import jakarta.persistence.ManyToMany;
import jakarta.persistence.ManyToOne;
import jakarta.persistence.OneToMany;
import jakarta.persistence.OneToOne;
import java.lang.annotation.Annotation;
import java.lang.reflect.Field;
import java.math.BigDecimal;
import java.sql.SQLException;
import java.util.List;
import java.util.UUID;
import org.hibernate.Hibernate;
import org.hibernate.LazyInitializationException;
import org.junit.jupiter.api.AfterAll;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.context.annotation.Import;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.transaction.support.TransactionTemplate;

@SpringBootTest
@Import(SqlRecorder.class)
class RelationshipMappingTest {

    private static final String SCHEMA = PostgresSchemaSupport.newSchemaName();
    private static final String SEED_ACCOUNT = "9010000017";
    private static final String SEED_CIF = "CIF-20260001";
    private static final String SEED_CUSTOMER_ID = "01950100-0000-7000-8000-000000000001";

    @DynamicPropertySource
    static void configureProperties(DynamicPropertyRegistry registry) {
        PostgresSchemaSupport.register(registry, SCHEMA);
    }

    @AfterAll
    static void cleanupSchema() throws SQLException {
        PostgresSchemaSupport.dropSchema(SCHEMA);
    }

    @Autowired private SqlRecorder sql;
    @Autowired private TransactionTemplate transaction;
    @Autowired private EntityManager entityManager;
    @Autowired private AccountRepository accounts;
    @Autowired private CustomerRepository customers;
    @Autowired private BranchRepository branches;
    @Autowired private JdbcClient jdbc;

    @BeforeEach
    void resetRecorder() {
        sql.clear();
    }

    @Test
    void defaultFetchTypeTiapAnnotationRelasi() throws Exception {
        assertEquals(FetchType.EAGER, defaultFetch(ManyToOne.class));
        assertEquals(FetchType.EAGER, defaultFetch(OneToOne.class));
        assertEquals(FetchType.LAZY, defaultFetch(OneToMany.class));
        assertEquals(FetchType.LAZY, defaultFetch(ManyToMany.class));
    }

    @Test
    void semuaManyToOneDiDomainDitulisLazy() {
        int checked = 0;
        for (Class<?> type : List.of(Account.class, CustomerContact.class, AccountEntry.class)) {
            for (Field field : type.getDeclaredFields()) {
                ManyToOne relation = field.getAnnotation(ManyToOne.class);
                if (relation != null) {
                    assertEquals(FetchType.LAZY, relation.fetch(), type.getSimpleName() + "." + field.getName());
                    checked++;
                }
            }
        }
        assertEquals(4, checked);
    }

    @Test
    void relasiLazyDiLuarTransaksiMelemparLazyInitializationException() {
        Account account = accounts.findByAccountNumber(SEED_ACCOUNT).orElseThrow();
        assertThrows(LazyInitializationException.class, () -> account.getCustomer().getFullName());

        Customer customer = customers.findByCifNumber(SEED_CIF).orElseThrow();
        assertThrows(LazyInitializationException.class, () -> customer.getContacts().size());
    }

    @Test
    void idProxyBisaDibacaTanpaQueryTambahan() {
        Account account = accounts.findByAccountNumber(SEED_ACCOUNT).orElseThrow();

        assertEquals(UUID.fromString(SEED_CUSTOMER_ID), account.getCustomer().getId());
        assertFalse(Hibernate.isInitialized(account.getCustomer()));
        assertEquals(1, sql.count());
    }

    @Test
    void getReferenceByIdMengisiForeignKeyTanpaSelect() {
        transaction.executeWithoutResult(status -> {
            Account account = new Account(
                    "9040000001",
                    customers.getReferenceById(UUID.fromString(SEED_CUSTOMER_ID)),
                    branches.getReferenceById(1L),
                    AccountProductType.GIRO,
                    "IDR",
                    BigDecimal.ZERO,
                    BigDecimal.ONE,
                    BankFixtures.CREATED);
            accounts.saveAndFlush(account);
            status.setRollbackOnly();
        });

        assertEquals(1, sql.count(), sql.statements()::toString);
        assertTrue(sql.statements().getFirst().startsWith("insert into"));
    }

    @Test
    void perubahanDiSisiInverseSajaTidakDitulisKeDatabase() {
        transaction.executeWithoutResult(status -> {
            Customer other = customers.findByCifNumber("CIF-20260002").orElseThrow();
            Account account = accounts.findByAccountNumber(SEED_ACCOUNT).orElseThrow();
            // Getter mengembalikan view read-only; reflection meniru domain yang membuka List-nya.
            inverseAccounts(other).add(account);
            entityManager.flush();

            assertEquals(SEED_CUSTOMER_ID,
                    jdbc.sql("SELECT CAST(customer_id AS text) FROM accounts WHERE account_number = :number")
                            .param("number", SEED_ACCOUNT)
                            .query(String.class)
                            .single());
            status.setRollbackOnly();
        });

        assertTrue(sql.statements().stream().noneMatch(s -> s.startsWith("update")), sql.statements()::toString);
    }

    @Test
    void cascadePersistMenyimpanKontakBersamaNasabah() {
        transaction.executeWithoutResult(status -> {
            Customer customer = new Customer(
                    "CIF-20269999", "3171000000000099", "Rina Contoh",
                    CustomerKycStatus.PENDING, BankFixtures.CREATED);
            customer.addContact(ContactType.EMAIL, "rina@example.com");
            customers.save(customer);
            entityManager.flush();
            status.setRollbackOnly();
        });

        assertEquals(2, sql.count(), sql.statements()::toString);
        assertTrue(sql.statements().get(1).contains("customer_contacts"));
    }

    @Test
    void orphanRemovalMenghapusBarisYangDikeluarkanDariKoleksi() {
        transaction.executeWithoutResult(status -> {
            Customer customer = customers.findByCifNumber(SEED_CIF).orElseThrow();
            CustomerContact contact = customer.getContacts().getFirst();
            sql.clear();

            customer.removeContact(contact);
            entityManager.flush();
            status.setRollbackOnly();
        });

        assertEquals(1, sql.count(), sql.statements()::toString);
        assertTrue(sql.statements().getFirst().startsWith("delete from"));
    }

    @Test
    void melepasSatuLayananDariSetMenghapusSatuBarisPenghubung() {
        transaction.executeWithoutResult(status -> {
            Account account = accounts.findByAccountNumber(SEED_ACCOUNT).orElseThrow();
            DigitalService statement = account.getServices().stream()
                    .filter(service -> service.getCode().equals("E_STATEMENT"))
                    .findFirst()
                    .orElseThrow();
            sql.clear();

            account.deactivateService(statement);
            entityManager.flush();
            status.setRollbackOnly();
        });

        assertEquals(1, sql.count(), sql.statements()::toString);
        assertTrue(sql.statements().getFirst().contains("where account_id=? and service_code=?"));
    }

    @SuppressWarnings("unchecked")
    private static List<Account> inverseAccounts(Customer customer) {
        try {
            Field field = Customer.class.getDeclaredField("accounts");
            field.setAccessible(true);
            return (List<Account>) field.get(Hibernate.unproxy(customer));
        } catch (ReflectiveOperationException ex) {
            throw new IllegalStateException(ex);
        }
    }

    private static FetchType defaultFetch(Class<? extends Annotation> annotation) throws NoSuchMethodException {
        return (FetchType) annotation.getMethod("fetch").getDefaultValue();
    }
}
