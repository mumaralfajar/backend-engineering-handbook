package com.example.belajar.caching;

import com.github.benmanes.caffeine.cache.stats.CacheStats;
import org.springframework.cache.Cache;
import org.springframework.cache.CacheManager;
import org.springframework.cache.annotation.CacheEvict;
import org.springframework.cache.annotation.Cacheable;
import org.springframework.cache.caffeine.CaffeineCache;
import org.springframework.stereotype.Service;

import java.time.Clock;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.atomic.AtomicInteger;
import java.util.concurrent.atomic.AtomicLong;

@Service
public class KenariProductCacheService {
    public record ProductParam(String code, String name, long dailyLimit) {}

    private final CacheManager cacheManager;
    private final CacheConfig.ClockHolder clockHolder;
    private final Map<String, ProductParam> sourceStore = new ConcurrentHashMap<>(Map.of(
            "TAB-KENARI", new ProductParam("TAB-KENARI", "Tabungan Kenari", 50_000_000L)
    ));
    private final AtomicInteger sourceLoadCount = new AtomicInteger();
    private final AtomicLong hitBaseline = new AtomicLong();
    private final AtomicLong missBaseline = new AtomicLong();

    public KenariProductCacheService(CacheManager cacheManager, CacheConfig.ClockHolder clockHolder) {
        this.cacheManager = cacheManager;
        this.clockHolder = clockHolder;
    }

    @Cacheable(cacheNames = "products", key = "#code", sync = true)
    public ProductParam getProduct(String code) {
        sourceLoadCount.incrementAndGet();
        ProductParam param = sourceStore.get(code);
        if (param == null) {
            throw new IllegalArgumentException("Produk tidak ditemukan: " + code);
        }
        return param;
    }

    @CacheEvict(cacheNames = "products", key = "#code")
    public ProductParam updateProduct(String code, long newDailyLimit) {
        ProductParam existing = sourceStore.get(code);
        String name = existing != null ? existing.name() : code;
        ProductParam updated = new ProductParam(code, name, newDailyLimit);
        sourceStore.put(code, updated);
        return updated;
    }

    public void setClockForTest(Clock clock) {
        clockHolder.setClock(clock);
    }

    public void resetForTest() {
        clockHolder.reset();
        Cache cache = cacheManager.getCache("products");
        if (cache != null) {
            cache.clear();
        }
        CacheStats stats = currentCaffeineStats();
        hitBaseline.set(stats.hitCount());
        missBaseline.set(stats.missCount());
        sourceLoadCount.set(0);
        sourceStore.put("TAB-KENARI", new ProductParam("TAB-KENARI", "Tabungan Kenari", 50_000_000L));
    }

    public int getSourceLoadCount() {
        return sourceLoadCount.get();
    }

    public int getHitCount() {
        return (int) (currentCaffeineStats().hitCount() - hitBaseline.get());
    }

    public int getMissCount() {
        return (int) (currentCaffeineStats().missCount() - missBaseline.get());
    }

    private CacheStats currentCaffeineStats() {
        Cache cache = cacheManager.getCache("products");
        if (cache instanceof CaffeineCache caffeineCache) {
            return caffeineCache.getNativeCache().stats();
        }
        return CacheStats.empty();
    }
}
