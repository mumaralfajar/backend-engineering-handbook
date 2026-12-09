// File: kode/bank-data/src/test/java/com/example/belajar/bankdata/BankingApiTest.java
package com.example.belajar.bankdata;

import static org.hamcrest.Matchers.containsString;
import static org.hamcrest.Matchers.not;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.content;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.sql.SQLException;
import java.util.List;
import java.util.UUID;
import java.util.concurrent.TimeUnit;
import org.junit.jupiter.api.AfterAll;
import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.TestInstance;
import org.junit.jupiter.api.Timeout;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.context.annotation.Import;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.test.json.JsonCompareMode;
import org.springframework.test.web.servlet.MockMvc;

@SpringBootTest
@AutoConfigureMockMvc
@Import(SqlRecorder.class)
@TestInstance(TestInstance.Lifecycle.PER_CLASS)
class BankingApiTest {

    private static final String SCHEMA = PostgresSchemaSupport.newSchemaName();
    private static final String CUSTOMER_SEED = "01950100-0000-7000-8000-000000000001";
    private static final long BUSY_BRANCH = 700L;
    private static final int BUSY_ACCOUNTS = 30;

    @DynamicPropertySource
    static void configureProperties(DynamicPropertyRegistry registry) {
        PostgresSchemaSupport.register(registry, SCHEMA);
    }

    @AfterAll
    static void cleanupSchema() throws SQLException {
        PostgresSchemaSupport.dropSchema(SCHEMA);
    }

    @Autowired private MockMvc mockMvc;
    @Autowired private SqlRecorder sql;
    @Autowired private JdbcClient jdbc;

    @BeforeAll
    void insertFixtures() {
        // Cabang tersendiri dengan banyak rekening, zona waktu WIT (UTC+9).
        BankFixtures.branch(jdbc, BUSY_BRANCH, "Asia/Jayapura");
        for (int n = 1; n <= BUSY_ACCOUNTS; n++) {
            UUID account = BankFixtures.customerWithAccount(jdbc, BUSY_BRANCH, n);
            if (n == 1) {
                // 14.59 UTC masih 31 Maret di Jayapura; 15.00 UTC sudah 1 April.
                BankFixtures.entry(jdbc, account, "TZ-1", "CREDIT", "10.00", "2026-03-31T14:59:59Z");
                BankFixtures.entry(jdbc, account, "TZ-2", "CREDIT", "20.00", "2026-03-31T15:00:00Z");
                BankFixtures.entry(jdbc, account, "TZ-3", "DEBIT", "5.00", "2026-04-02T00:00:00Z");
            }
        }
    }

    @BeforeEach
    void resetRecorder() {
        sql.clear();
    }

    @Test
    void getAccountMengembalikanSaldoPresisiDenganSatuQuery() throws Exception {
        mockMvc.perform(get("/api/v1/accounts/9010000017"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.customerId").value(CUSTOMER_SEED))
                .andExpect(jsonPath("$.branchId").value(1))
                .andExpect(content().string(containsString("\"balance\":15000000.00")));

        assertEquals(1, sql.count(), sql.statements()::toString);
    }

    @Test
    void daftarRekeningCabangMemakaiEmpatQueryBerapaPunIsiHalamannya() throws Exception {
        for (int size : List.of(5, 25)) {
            sql.clear();
            mockMvc.perform(get("/api/v1/branches/{id}/accounts", BUSY_BRANCH).param("size", String.valueOf(size)))
                    .andExpect(status().isOk())
                    .andExpect(jsonPath("$.items.length()").value(size))
                    .andExpect(jsonPath("$.totalItems").value(BUSY_ACCOUNTS))
                    .andExpect(jsonPath("$.items[0].accountNumber").value(BankFixtures.accountNumber(1)))
                    .andExpect(jsonPath("$.items[0].customerName").value("Nasabah Uji 0001"))
                    .andExpect(jsonPath("$.items[0].services[0]").value("E_STATEMENT"))
                    .andExpect(jsonPath("$.items[0].services[1]").value("MOBILE_BANKING"));
            // Cabang, halaman, hitungan, services.
            assertEquals(4, sql.count(), sql.statements()::toString);
        }
    }

    @Test
    void mutasiUrutTerbaruDanTanggalMengikutiZonaWaktuCabang() throws Exception {
        String url = "/api/v1/accounts/" + BankFixtures.accountNumber(1) + "/entries";

        mockMvc.perform(get(url))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.items[0].referenceNumber").value("TZ-3"))
                .andExpect(jsonPath("$.items[2].referenceNumber").value("TZ-1"))
                .andExpect(jsonPath("$.totalItems").value(3));

        mockMvc.perform(get(url).param("from", "2026-04-01").param("to", "2026-04-01"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.totalItems").value(1))
                .andExpect(jsonPath("$.items[0].referenceNumber").value("TZ-2"));

        mockMvc.perform(get(url).param("to", "2026-03-31"))
                .andExpect(jsonPath("$.totalItems").value(1))
                .andExpect(jsonPath("$.items[0].referenceNumber").value("TZ-1"));

        sql.clear();
        mockMvc.perform(get(url).param("size", "2").param("page", "1"))
                .andExpect(jsonPath("$.items.length()").value(1))
                .andExpect(jsonPath("$.totalPages").value(2));
        // Rekening beserta cabang, lalu mutasi. Hitungan total diturunkan dari halaman terakhir.
        assertEquals(2, sql.count(), sql.statements()::toString);

        sql.clear();
        mockMvc.perform(get(url).param("size", "2")).andExpect(jsonPath("$.totalItems").value(3));
        assertEquals(3, sql.count(), sql.statements()::toString);
    }

    @Test
    void detailNasabahDuaQueryTanpaNik() throws Exception {
        mockMvc.perform(get("/api/v1/customers/" + BankFixtures.cifNumber(2)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.fullName").value("Nasabah Uji 0002"))
                .andExpect(jsonPath("$.accounts.length()").value(1))
                .andExpect(jsonPath("$.contacts.length()").value(2))
                .andExpect(content().string(not(containsString("3179000000000002"))));

        assertEquals(2, sql.count(), sql.statements()::toString);
    }

    @Test
    void laporanAktivitasMenerimaSortDariAllowList() throws Exception {
        mockMvc.perform(get("/api/v1/branches/1/activity-report")
                        .param("from", "2026-01-01").param("to", "2026-12-31")
                        .param("sort", "totalCredit").param("direction", "desc"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[0].accountNumber").value("9010000017"))
                .andExpect(jsonPath("$[0].entryCount").value(3))
                .andExpect(content().string(containsString("\"totalCredit\":20000000.00")))
                .andExpect(content().string(containsString("\"totalDebit\":5000000.00")));
    }

    @Test
    void parameterTidakValidSelalu400() throws Exception {
        String report = "/api/v1/branches/1/activity-report?from=2026-01-01&to=2026-02-01";
        String entries = "/api/v1/accounts/9010000017/entries";
        for (String url : List.of(
                "/api/v1/branches/abc/accounts",
                "/api/v1/branches/0/accounts",
                "/api/v1/branches/-1/accounts",
                "/api/v1/branches/99999999999999999999/accounts",
                "/api/v1/branches/1/accounts?page=-1",
                "/api/v1/branches/1/accounts?page=10001",
                "/api/v1/branches/1/accounts?page=2147483647",
                "/api/v1/branches/1/accounts?page=abc",
                "/api/v1/branches/1/accounts?size=0",
                "/api/v1/branches/1/accounts?size=51",
                entries + "?size=51",
                entries + "?from=2026-13-01",
                entries + "?from=kemarin",
                entries + "?from=%2B999999999-01-01",
                entries + "?to=%2B999999999-12-31",
                entries + "?from=1999-12-31",
                entries + "?from=2026-02-02&to=2026-02-01",
                "/api/v1/accounts/ABC/entries",
                "/api/v1/accounts/90100%0000017",
                "/api/v1/accounts/123",
                "/api/v1/customers/budi",
                report + "&sort=nik",
                report + "&sort=account_number",
                report + "&sort=totalCredit&sort=totalDebit",
                report + "&direction=DESC;select",
                report + "&limit=0",
                report + "&limit=101",
                "/api/v1/branches/1/activity-report",
                "/api/v1/branches/1/activity-report?from=2026-01-01&to=",
                "/api/v1/branches/1/activity-report?from=&to=2026-01-01")) {
            // URI dipakai apa adanya agar urutan persen tidak di-encode dua kali.
            mockMvc.perform(get(java.net.URI.create(url.replace(";", "%3B"))))
                    .andExpect(result -> assertEquals(400, result.getResponse().getStatus(), url));
        }
    }

    @Test
    void dataTidakDikenalMengembalikan404() throws Exception {
        for (String url : List.of(
                "/api/v1/branches/999/accounts",
                "/api/v1/branches/999/activity-report?from=2026-01-01&to=2026-02-01",
                "/api/v1/accounts/9999999999",
                "/api/v1/accounts/9999999999/entries",
                "/api/v1/customers/CIF-99999999")) {
            mockMvc.perform(get(url))
                    .andExpect(status().isNotFound())
                    .andExpect(content().contentTypeCompatibleWith(MediaType.APPLICATION_PROBLEM_JSON));
        }
    }

    @Test
    void bukaRekeningLaluDuplikatMengembalikan201Dan409() throws Exception {
        String body = accountBody("\"9040000088\"", CUSTOMER_SEED, "1", "5000000.00", "30000000.00");

        String created = mockMvc.perform(post("/api/v1/accounts")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(body))
                .andExpect(status().isCreated())
                .andExpect(header().string("Location", "/api/v1/accounts/9040000088"))
                .andReturn().getResponse().getContentAsString();

        mockMvc.perform(get("/api/v1/accounts/9040000088"))
                .andExpect(content().json(created, JsonCompareMode.STRICT));

        mockMvc.perform(post("/api/v1/accounts").contentType(MediaType.APPLICATION_JSON).content(body))
                .andExpect(status().isConflict());
    }

    @Test
    void ubahLimitHarianTersimpan() throws Exception {
        mockMvc.perform(patch("/api/v1/accounts/9020000015/daily-limit")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{ \"dailyTransferLimit\": 65000000.00 }"))
                .andExpect(status().isOk());

        mockMvc.perform(get("/api/v1/accounts/9020000015"))
                .andExpect(jsonPath("$.dailyTransferLimit").value(65000000.00));
    }

    @Test
    @Timeout(value = 30, unit = TimeUnit.SECONDS, threadMode = Timeout.ThreadMode.SEPARATE_THREAD)
    void bodyTidakValidDitolakTanpaMenambahBaris() throws Exception {
        long before = accountCount();

        for (String number : List.of("\"9040 000004\"", "\"ABCDEF1234\"", "\"904000\\u00000\"", "null")) {
            mockMvc.perform(post("/api/v1/accounts")
                            .contentType(MediaType.APPLICATION_JSON)
                            .content(accountBody(number, CUSTOMER_SEED, "1", "1.00", "1.00")))
                    .andExpect(status().isBadRequest())
                    .andExpect(jsonPath("$.errors[0].field").value("accountNumber"));
        }
        for (String amount : List.of("100000000000000000000", "0.005", "1e2147483647", "-1", "null")) {
            mockMvc.perform(post("/api/v1/accounts")
                            .contentType(MediaType.APPLICATION_JSON)
                            .content(accountBody("\"9040000096\"", CUSTOMER_SEED, "1", amount, "1.00")))
                    .andExpect(status().isBadRequest());
            // Method ini punya @Pattern di path, jadi errornya lewat jalur method validation.
            mockMvc.perform(patch("/api/v1/accounts/9010000017/daily-limit")
                            .contentType(MediaType.APPLICATION_JSON)
                            .content("{ \"dailyTransferLimit\": " + amount + " }"))
                    .andExpect(status().isBadRequest())
                    .andExpect(jsonPath("$.title").value("Permintaan tidak valid"))
                    .andExpect(jsonPath("$.errors[0].field").value("dailyTransferLimit"));
        }
        mockMvc.perform(post("/api/v1/accounts")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(accountBody("\"9040000096\"", CUSTOMER_SEED, "999", "1.00", "1.00")))
                .andExpect(status().is(422));
        mockMvc.perform(post("/api/v1/accounts")
                        .contentType(MediaType.APPLICATION_JSON)
                        .accept(MediaType.APPLICATION_XML)
                        .content(accountBody("\"9040000096\"", CUSTOMER_SEED, "1", "1.00", "1.00")))
                .andExpect(status().isNotAcceptable());

        assertEquals(before, accountCount());
    }

    private long accountCount() {
        return jdbc.sql("SELECT COUNT(*) FROM accounts").query(Long.class).single();
    }

    private static String accountBody(
            String numberJson, String customerId, String branchId, String balance, String limit) {
        return """
                {
                  "accountNumber": %s,
                  "customerId": "%s",
                  "branchId": %s,
                  "productType": "SAVINGS",
                  "initialBalance": %s,
                  "dailyTransferLimit": %s
                }
                """.formatted(numberJson, customerId, branchId, balance, limit);
    }
}
