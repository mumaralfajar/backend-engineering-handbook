// File: kode/bank-data/src/test/java/com/example/belajar/bankdata/BankFixtures.java
package com.example.belajar.bankdata;

import java.time.Instant;
import java.time.ZoneOffset;
import java.util.UUID;
import org.springframework.jdbc.core.simple.JdbcClient;

// Data uji ditulis lewat SQL agar tidak ikut tercatat oleh SqlRecorder.
final class BankFixtures {

    static final Instant CREATED = Instant.parse("2026-01-05T02:00:00Z");

    private BankFixtures() {
    }

    static void branch(JdbcClient jdbc, long id, String timezone) {
        jdbc.sql("""
                INSERT INTO branches (id, code, name, city, timezone, created_at)
                VALUES (:id, :code, 'Cabang Uji', 'Kota Uji', :timezone, :at)
                ON CONFLICT DO NOTHING
                """)
                .param("id", id)
                .param("code", "UJI-" + id)
                .param("timezone", timezone)
                .param("at", CREATED.atOffset(ZoneOffset.UTC))
                .update();
    }

    // Satu nasabah dengan satu rekening, dua layanan, dan dua kontak.
    static UUID customerWithAccount(JdbcClient jdbc, long branchId, int n) {
        UUID customerId = new UUID(1L, n);
        UUID accountId = new UUID(2L, n);
        jdbc.sql("""
                INSERT INTO customers (id, cif_number, nik, full_name, kyc_status, created_at)
                VALUES (:id, :cif, :nik, :name, 'VERIFIED', :at)
                """)
                .param("id", customerId)
                .param("cif", cifNumber(n))
                .param("nik", "3179%012d".formatted(n))
                .param("name", "Nasabah Uji %04d".formatted(n))
                .param("at", CREATED.atOffset(ZoneOffset.UTC))
                .update();
        jdbc.sql("""
                INSERT INTO accounts (id, account_number, customer_id, branch_id, product_type, currency,
                                      balance, status, opened_at, updated_at)
                VALUES (:id, :number, :customerId, :branchId, 'SAVINGS', 'IDR', 0, 'ACTIVE', :at, :at)
                """)
                .param("id", accountId)
                .param("number", accountNumber(n))
                .param("customerId", customerId)
                .param("branchId", branchId)
                .param("at", CREATED.atOffset(ZoneOffset.UTC))
                .update();
        jdbc.sql("""
                INSERT INTO digital_services (code, name)
                VALUES ('E_STATEMENT', 'Rekening koran elektronik'), ('MOBILE_BANKING', 'Mobile banking')
                ON CONFLICT DO NOTHING
                """)
                .update();
        jdbc.sql("""
                INSERT INTO account_services (account_id, service_code)
                VALUES (:id, 'E_STATEMENT'), (:id, 'MOBILE_BANKING')
                """)
                .param("id", accountId)
                .update();
        jdbc.sql("""
                INSERT INTO customer_contacts (id, customer_id, contact_type, contact_value)
                VALUES (gen_random_uuid(), :id, 'EMAIL', :email), (gen_random_uuid(), :id, 'PHONE', :phone)
                """)
                .param("id", customerId)
                .param("email", "uji%d@example.com".formatted(n))
                .param("phone", "+62000%07d".formatted(n))
                .update();
        return accountId;
    }

    static void entry(JdbcClient jdbc, UUID accountId, String reference, String direction, String amount, String at) {
        jdbc.sql("""
                INSERT INTO account_entries
                    (id, account_id, posted_at, direction, amount, description, reference_number)
                VALUES (gen_random_uuid(), :accountId, CAST(:at AS timestamptz), :direction,
                        CAST(:amount AS numeric), 'Mutasi uji', :reference)
                """)
                .param("accountId", accountId)
                .param("at", at)
                .param("direction", direction)
                .param("amount", amount)
                .param("reference", reference)
                .update();
    }

    static String accountNumber(int n) {
        return "70%08d".formatted(n);
    }

    static String cifNumber(int n) {
        return "CIF-7%07d".formatted(n);
    }
}
