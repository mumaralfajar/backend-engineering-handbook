// File: solusi/latihan-1/src/test/java/com/example/belajar/latihan1/Latihan1RelationTest.java
package com.example.belajar.latihan1;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

import jakarta.persistence.EntityManager;
import jakarta.persistence.FetchType;
import jakarta.persistence.ManyToMany;
import jakarta.persistence.ManyToOne;
import jakarta.persistence.OneToMany;
import java.lang.reflect.Field;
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
class Latihan1RelationTest {

    private static final String SCHEMA = SolutionDb.newSchema();

    @DynamicPropertySource
    static void registerProps(DynamicPropertyRegistry registry) {
        SolutionDb.register(registry, SCHEMA);
    }

    @AfterAll
    static void cleanup() throws SQLException {
        SolutionDb.drop(SCHEMA);
    }

    @Autowired private SqlRecorder sql;
    @Autowired private TransactionTemplate transaction;
    @Autowired private EntityManager entityManager;
    @Autowired private BranchRepository branches;
    @Autowired private CertificationRepository certifications;
    @Autowired private JdbcClient jdbc;

    private Long jakartaId;
    private UUID officerId;

    @BeforeEach
    void seed() {
        jdbc.sql("DELETE FROM officer_certifications").update();
        jdbc.sql("DELETE FROM officers").update();
        jdbc.sql("DELETE FROM branches").update();
        transaction.executeWithoutResult(status -> {
            Branch jakarta = branches.save(new Branch("JKT-01", "Cabang Jakarta"));
            Officer officer = jakarta.addOfficer("Dewi Lestari");
            officer.certify(certifications.getReferenceById("KEPATUHAN"));
            officer.certify(certifications.getReferenceById("KREDIT_MIKRO"));
            entityManager.flush();
            jakartaId = jakarta.getId();
            officerId = officer.getId();
        });
        sql.clear();
    }

    @Test
    void defaultFetchDanPilihanLazyDiSisiOfficer() throws Exception {
        assertEquals(FetchType.EAGER, ManyToOne.class.getMethod("fetch").getDefaultValue());
        assertEquals(FetchType.LAZY, OneToMany.class.getMethod("fetch").getDefaultValue());
        assertEquals(FetchType.LAZY, ManyToMany.class.getMethod("fetch").getDefaultValue());

        Field branch = Officer.class.getDeclaredField("branch");
        assertEquals(FetchType.LAZY, branch.getAnnotation(ManyToOne.class).fetch());
    }

    @Test
    void relasiLazyDiLuarTransaksiMelemparLazyInitializationException() {
        Officer officer = transaction.execute(status -> entityManager.find(Officer.class, officerId));

        assertThrows(LazyInitializationException.class, () -> officer.getBranch().getName());
        assertThrows(LazyInitializationException.class, () -> officer.getCertifications().size());
    }

    @Test
    void addOfficerMengisiKeduaSisiDanCascadeMenyimpanAnak() {
        transaction.executeWithoutResult(status -> {
            Branch branch = branches.findById(jakartaId).orElseThrow();
            Officer added = branch.addOfficer("Agus Pratama");
            entityManager.flush();

            assertEquals(branch, added.getBranch());
            assertEquals(2, branch.getOfficers().size());
        });

        assertEquals(2L, jdbc.sql("SELECT COUNT(*) FROM officers WHERE branch_id = :id")
                .param("id", jakartaId).query(Long.class).single());
    }

    @Test
    void hanyaSisiPemilikYangMenentukanForeignKey() {
        Long otherId = transaction.execute(status -> branches.save(new Branch("MKS-01", "Cabang Makassar")).getId());

        // Mengubah sisi inverse saja: tidak ada UPDATE.
        transaction.executeWithoutResult(status -> {
            Branch other = branches.findById(otherId).orElseThrow();
            Officer officer = entityManager.find(Officer.class, officerId);
            inverseList(other).add(officer);
            entityManager.flush();
        });
        assertEquals(jakartaId, branchOfOfficer());

        // Mengubah sisi pemilik: FK berpindah.
        transaction.executeWithoutResult(status -> {
            Branch other = branches.findById(otherId).orElseThrow();
            entityManager.find(Officer.class, officerId).moveTo(other);
        });
        assertEquals(otherId, branchOfOfficer());
    }

    @Test
    void orphanRemovalMenghapusPetugasYangDilepasDariCabang() {
        transaction.executeWithoutResult(status -> {
            Branch branch = branches.findById(jakartaId).orElseThrow();
            Officer officer = branch.getOfficers().getFirst();
            sql.clear();

            branch.removeOfficer(officer);
            entityManager.flush();
        });

        // Baris penghubung sertifikasi dihapus lebih dulu, baru petugasnya.
        List<String> statements = sql.statements();
        assertEquals(2, statements.size(), statements::toString);
        assertTrue(statements.get(0).startsWith("delete from") && statements.get(0).contains("officer_certifications"));
        assertTrue(statements.get(1).startsWith("delete from") && statements.get(1).contains("officers"));
        assertEquals(0L, jdbc.sql("SELECT COUNT(*) FROM officers").query(Long.class).single());
        assertEquals(2L, jdbc.sql("SELECT COUNT(*) FROM certifications").query(Long.class).single());
    }

    @Test
    void melepasSatuSertifikasiMenghapusTepatSatuBaris() {
        transaction.executeWithoutResult(status -> {
            Officer officer = entityManager.find(Officer.class, officerId);
            Certification kepatuhan = officer.getCertifications().stream()
                    .filter(c -> c.getCode().equals("KEPATUHAN")).findFirst().orElseThrow();
            sql.clear();

            officer.revoke(kepatuhan);
            entityManager.flush();
        });

        assertEquals(1, sql.count(), sql.statements()::toString);
        assertTrue(sql.statements().getFirst().contains("where officer_id=? and certification_code=?"));
        assertEquals(1L, jdbc.sql("SELECT COUNT(*) FROM officer_certifications").query(Long.class).single());
    }

    private Long branchOfOfficer() {
        return jdbc.sql("SELECT branch_id FROM officers WHERE id = :id")
                .param("id", officerId).query(Long.class).single();
    }

    @SuppressWarnings("unchecked")
    private static List<Officer> inverseList(Branch branch) {
        try {
            Field field = Branch.class.getDeclaredField("officers");
            field.setAccessible(true);
            return (List<Officer>) field.get(Hibernate.unproxy(branch));
        } catch (ReflectiveOperationException ex) {
            throw new IllegalStateException(ex);
        }
    }
}
