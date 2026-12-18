package com.example.belajar.caching;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.cache.CacheManager;
import org.springframework.cache.caffeine.CaffeineCacheManager;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MockMvc;

import java.time.Clock;
import java.time.Instant;
import java.time.ZoneOffset;
import java.util.List;
import java.util.concurrent.CompletableFuture;
import java.util.stream.IntStream;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertInstanceOf;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@SpringBootTest
@AutoConfigureMockMvc
class BankCachingApplicationTests {

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private KenariProductCacheService productCache;

    @Autowired
    private KenariLiveBalanceService liveBalance;

    @Autowired
    private CacheManager cacheManager;

    @BeforeEach
    void reset() {
        productCache.resetForTest();
        liveBalance.setBalanceForTest("9010000017", 10_000_000L);
    }

    @Test
    void cacheHitMissDanTtlBerjalanDeterministik() throws Exception {
        Instant t0 = Instant.parse("2026-06-15T08:00:00Z");
        productCache.setClockForTest(Clock.fixed(t0, ZoneOffset.UTC));

        mockMvc.perform(get("/api/v1/products/TAB-KENARI"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.dailyLimit").value(50_000_000L));
        mockMvc.perform(get("/api/v1/products/TAB-KENARI"))
                .andExpect(status().isOk());

        assertEquals(1, productCache.getMissCount());
        assertEquals(1, productCache.getHitCount());
        assertEquals(1, productCache.getSourceLoadCount());

        productCache.setClockForTest(Clock.fixed(t0.plusSeconds(301), ZoneOffset.UTC));
        mockMvc.perform(get("/api/v1/products/TAB-KENARI"))
                .andExpect(status().isOk());

        assertEquals(2, productCache.getMissCount());
        assertEquals(2, productCache.getSourceLoadCount());
    }

    @Test
    void updateProdukMengEvictCacheDanSingleFlightMencegahStampede() throws Exception {
        List<CompletableFuture<KenariProductCacheService.ProductParam>> calls = IntStream.range(0, 8)
                .mapToObj(i -> CompletableFuture.supplyAsync(() -> productCache.getProduct("TAB-KENARI")))
                .toList();
        CompletableFuture.allOf(calls.toArray(CompletableFuture[]::new)).join();
        assertEquals(1, productCache.getSourceLoadCount(), "Single-flight wajib memanggil sumber satu kali");

        mockMvc.perform(put("/api/v1/products/TAB-KENARI")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"dailyLimit\":90000000}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.dailyLimit").value(90_000_000L));

        mockMvc.perform(get("/api/v1/products/TAB-KENARI"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.dailyLimit").value(90_000_000L));
    }

    @Test
    void saldoSelaluLiveDenganHeaderNoStore() throws Exception {
        mockMvc.perform(get("/api/v1/accounts/9010000017/balance"))
                .andExpect(status().isOk())
                .andExpect(header().string("Cache-Control", "no-store"))
                .andExpect(jsonPath("$.balance").value(10_000_000L));

        liveBalance.setBalanceForTest("9010000017", 12_500_000L);

        mockMvc.perform(get("/api/v1/accounts/9010000017/balance"))
                .andExpect(status().isOk())
                .andExpect(header().string("Cache-Control", "no-store"))
                .andExpect(jsonPath("$.balance").value(12_500_000L));
    }

    @Test
    void cacheManagerMemakaiCaffeineDanValidasiLimitNegatifDitolak() throws Exception {
        assertInstanceOf(CaffeineCacheManager.class, cacheManager);

        mockMvc.perform(put("/api/v1/products/TAB-KENARI")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"dailyLimit\":-1}"))
                .andExpect(status().isBadRequest());
    }
}
