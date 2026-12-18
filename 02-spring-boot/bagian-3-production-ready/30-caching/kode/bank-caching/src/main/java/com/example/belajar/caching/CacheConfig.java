package com.example.belajar.caching;

import com.github.benmanes.caffeine.cache.Caffeine;
import org.springframework.cache.CacheManager;
import org.springframework.cache.annotation.EnableCaching;
import org.springframework.cache.caffeine.CaffeineCacheManager;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.concurrent.atomic.AtomicReference;

@Configuration
@EnableCaching
public class CacheConfig {

    public static final class ClockHolder {
        private final AtomicReference<Clock> clock = new AtomicReference<>(Clock.systemUTC());

        public Instant now() {
            return Instant.now(clock.get());
        }

        public void setClock(Clock nextClock) {
            clock.set(nextClock);
        }

        public void reset() {
            clock.set(Clock.systemUTC());
        }
    }

    @Bean
    public ClockHolder cacheClockHolder() {
        return new ClockHolder();
    }

    @Bean
    public CacheManager cacheManager(ClockHolder clockHolder) {
        CaffeineCacheManager manager = new CaffeineCacheManager("products");
        manager.setCaffeine(
                Caffeine.newBuilder()
                        .maximumSize(1_000)
                        .expireAfterWrite(Duration.ofMinutes(5))
                        .ticker(() -> {
                            Instant now = clockHolder.now();
                            return now.getEpochSecond() * 1_000_000_000L + now.getNano();
                        })
                        .recordStats()
        );
        return manager;
    }
}
