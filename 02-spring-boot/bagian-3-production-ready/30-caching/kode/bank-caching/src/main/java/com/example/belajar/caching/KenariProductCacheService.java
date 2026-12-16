package com.example.belajar.caching;

import org.springframework.stereotype.Service;

import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.Map;
import java.util.concurrent.CompletableFuture;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.atomic.AtomicInteger;

@Service
public class KenariProductCacheService {
    public record ProductParam(String code, String name, long dailyLimit) {}
    private record CacheEntry(ProductParam value, Instant expiresAt) {}

    private static final Duration TTL = Duration.ofMinutes(5);

    private Clock clock = Clock.systemUTC();
    private final Map<String, ProductParam> sourceStore = new ConcurrentHashMap<>(Map.of(
            "TAB-KENARI", new ProductParam("TAB-KENARI", "Tabungan Kenari", 50_000_000L)
    ));
    private final Map<String, CacheEntry> cache = new ConcurrentHashMap<>();
    private final Map<String, CompletableFuture<ProductParam>> inFlight = new ConcurrentHashMap<>();
    private final AtomicInteger sourceLoadCount = new AtomicInteger();
    private final AtomicInteger hitCount = new AtomicInteger();
    private final AtomicInteger missCount = new AtomicInteger();

    public ProductParam getProduct(String code) {
        Instant now = Instant.now(clock);
        CacheEntry entry = cache.get(code);
        if (entry != null && now.isBefore(entry.expiresAt())) {
            hitCount.incrementAndGet();
            return entry.value();
        }
        missCount.incrementAndGet();

        CompletableFuture<ProductParam> created = new CompletableFuture<>();
        CompletableFuture<ProductParam> existing = inFlight.putIfAbsent(code, created);
        if (existing != null) {
            return existing.join();
        }
        try {
            ProductParam loaded = loadFromSource(code);
            cache.put(code, new CacheEntry(loaded, now.plus(TTL)));
            created.complete(loaded);
            return loaded;
        } catch (RuntimeException ex) {
            created.completeExceptionally(ex);
            throw ex;
        } finally {
            inFlight.remove(code, created);
        }
    }

    private ProductParam loadFromSource(String code) {
        sourceLoadCount.incrementAndGet();
        ProductParam param = sourceStore.get(code);
        if (param == null) {
            throw new IllegalArgumentException("Produk tidak ditemukan: " + code);
        }
        return param;
    }

    public ProductParam updateProduct(String code, long newDailyLimit) {
        ProductParam existing = sourceStore.get(code);
        String name = existing != null ? existing.name() : code;
        ProductParam updated = new ProductParam(code, name, newDailyLimit);
        sourceStore.put(code, updated);
        cache.remove(code);
        return updated;
    }

    public void setClockForTest(Clock clock) {
        this.clock = clock;
    }

    public void resetForTest() {
        this.clock = Clock.systemUTC();
        cache.clear();
        inFlight.clear();
        sourceLoadCount.set(0);
        hitCount.set(0);
        missCount.set(0);
        sourceStore.put("TAB-KENARI", new ProductParam("TAB-KENARI", "Tabungan Kenari", 50_000_000L));
    }

    public int getSourceLoadCount() {
        return sourceLoadCount.get();
    }

    public int getHitCount() {
        return hitCount.get();
    }

    public int getMissCount() {
        return missCount.get();
    }
}
