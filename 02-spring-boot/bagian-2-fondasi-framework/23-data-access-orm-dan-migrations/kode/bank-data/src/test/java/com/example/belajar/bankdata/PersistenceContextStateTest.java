// File: kode/bank-data/src/test/java/com/example/belajar/bankdata/PersistenceContextStateTest.java
package com.example.belajar.bankdata;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNotSame;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertSame;
import static org.junit.jupiter.api.Assertions.assertTrue;

import com.example.belajar.bankdata.domain.Account;
import com.example.belajar.bankdata.domain.Branch;
import com.example.belajar.bankdata.domain.Customer;
import com.example.belajar.bankdata.repository.AccountRepository;
import java.math.BigDecimal;
import java.sql.SQLException;
import java.time.Instant;
import java.util.HashSet;
import java.util.Set;
import java.util.UUID;
import org.hibernate.proxy.HibernateProxy;
import org.junit.jupiter.api.AfterAll;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.data.jpa.test.autoconfigure.DataJpaTest;
import org.springframework.boot.jdbc.test.autoconfigure.AutoConfigureTestDatabase;
import org.springframework.boot.jdbc.test.autoconfigure.AutoConfigureTestDatabase.Replace;
import org.springframework.boot.jpa.test.autoconfigure.TestEntityManager;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;

@DataJpaTest
@AutoConfigureTestDatabase(replace = Replace.NONE)
class PersistenceContextStateTest {

    private static final String SCHEMA = PostgresSchemaSupport.newSchemaName();

    @DynamicPropertySource
    static void configureProperties(DynamicPropertyRegistry registry) {
        PostgresSchemaSupport.register(registry, SCHEMA);
    }

    @AfterAll
    static void cleanupSchema() throws SQLException {
        PostgresSchemaSupport.dropSchema(SCHEMA);
    }

    @Autowired
    private TestEntityManager entityManager;

    @Autowired
    private AccountRepository accountRepository;

    @Test
    void transientKeManagedMenghasilkanIdentitasTunggalDiFirstLevelCache() {
        Branch branch = new Branch("MDN-01", "Cabang Medan Merdeka", "Medan", "Asia/Jakarta", Instant.now());

        Branch managed = entityManager.persistAndFlush(branch);
        Branch foundAgain = entityManager.find(Branch.class, managed.getId());

        assertSame(managed, foundAgain);
    }

    @Test
    void dirtyCheckingMengirimUpdateOtomatisTanpaMemanggilSave() {
        Account managed = accountRepository.findByAccountNumber("9010000017").orElseThrow();
        BigDecimal updatedLimit = new BigDecimal("35000000.00");

        managed.updateDailyTransferLimit(updatedLimit, Instant.parse("2026-06-06T08:00:00Z"));
        entityManager.flush();
        entityManager.clear();

        Account reloaded = accountRepository.findByAccountNumber("9010000017").orElseThrow();
        assertEquals(0, updatedLimit.compareTo(reloaded.getDailyTransferLimit()));
    }

    @Test
    void detachMelepaskanTrackingSampaiMergeDipanggil() {
        Account account = accountRepository.findByAccountNumber("9010000017").orElseThrow();
        BigDecimal initialLimit = account.getDailyTransferLimit();

        entityManager.detach(account);
        BigDecimal limitDetached = new BigDecimal("42000000.00");
        account.updateDailyTransferLimit(limitDetached, Instant.parse("2026-06-06T09:00:00Z"));
        entityManager.flush();

        // Karena sudah detached, flush tidak menyentuh DB.
        entityManager.clear();
        Account stillOld = accountRepository.findByAccountNumber("9010000017").orElseThrow();
        assertEquals(0, initialLimit.compareTo(stillOld.getDailyTransferLimit()));

        Account reattached = entityManager.merge(account);
        entityManager.flush();
        entityManager.clear();

        Account afterMerge = accountRepository.findByAccountNumber("9010000017").orElseThrow();
        assertEquals(0, limitDetached.compareTo(afterMerge.getDailyTransferLimit()));
        assertEquals(reattached.getId(), afterMerge.getId());
    }

    @Test
    void clearMengosongkanPersistenceContextSehinggaMemuatInstanceBaru() {
        Account firstRef = accountRepository.findByAccountNumber("9010000017").orElseThrow();
        entityManager.clear();
        Account secondRef = accountRepository.findByAccountNumber("9010000017").orElseThrow();

        assertNotSame(firstRef, secondRef);
        assertEquals(firstRef.getId(), secondRef.getId());
    }

    @Test
    void removeMenghapusEntitasDariDatabaseSaatFlush() {
        Branch branch = entityManager.persistAndFlush(
                new Branch("PLM-01", "Cabang Palembang", "Palembang", "Asia/Jakarta", Instant.now()));
        Long branchId = branch.getId();

        entityManager.remove(branch);
        entityManager.flush();
        entityManager.clear();

        assertNull(entityManager.find(Branch.class, branchId));
    }

    @Test
    void equalsTetapSimetrisAntaraEntityAsliDanProxyHibernate() {
        Account account = accountRepository.findByAccountNumber("9010000017").orElseThrow();
        Branch branch = entityManager.find(Branch.class, 1L);
        Customer customer = entityManager.find(
                Customer.class, UUID.fromString("01950100-0000-7000-8000-000000000001"));
        entityManager.clear();

        assertSimetrisDenganProxy(account, Account.class, account.getId());
        assertSimetrisDenganProxy(branch, Branch.class, branch.getId());
        assertSimetrisDenganProxy(customer, Customer.class, customer.getId());
    }

    private <T> void assertSimetrisDenganProxy(T detached, Class<T> type, Object id) {
        // getReference mengembalikan proxy yang field-nya masih kosong.
        T proxy = entityManager.getEntityManager().getReference(type, id);
        assertTrue(proxy instanceof HibernateProxy, "harus proxy: " + type.getSimpleName());

        assertTrue(detached.equals(proxy), "asli.equals(proxy): " + type.getSimpleName());
        assertTrue(proxy.equals(detached), "proxy.equals(asli): " + type.getSimpleName());
        Set<T> berisiProxy = new HashSet<>();
        berisiProxy.add(proxy);
        assertTrue(berisiProxy.contains(detached), "set(proxy).contains(asli): " + type.getSimpleName());
        Set<T> berisiAsli = new HashSet<>();
        berisiAsli.add(detached);
        assertTrue(berisiAsli.contains(proxy), "set(asli).contains(proxy): " + type.getSimpleName());
    }
}
