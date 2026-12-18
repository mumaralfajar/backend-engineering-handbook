package com.example.belajar.caching;

import jakarta.validation.Valid;
import jakarta.validation.constraints.Positive;
import org.springframework.http.CacheControl;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.util.Map;

@RestController
@RequestMapping("/api/v1")
public class KenariCachingController {
    private final KenariProductCacheService productCache;
    private final KenariLiveBalanceService liveBalance;

    public KenariCachingController(
            KenariProductCacheService productCache,
            KenariLiveBalanceService liveBalance
    ) {
        this.productCache = productCache;
        this.liveBalance = liveBalance;
    }

    public record UpdateProductRequest(@Positive long dailyLimit) {}

    @GetMapping("/products/{code}")
    public KenariProductCacheService.ProductParam getProduct(@PathVariable String code) {
        return productCache.getProduct(code);
    }

    @PutMapping("/products/{code}")
    public KenariProductCacheService.ProductParam updateProduct(
            @PathVariable String code,
            @RequestBody @Valid UpdateProductRequest body
    ) {
        return productCache.updateProduct(code, body.dailyLimit());
    }

    @GetMapping("/accounts/{accountNumber}/balance")
    public ResponseEntity<Map<String, Object>> getBalance(@PathVariable String accountNumber) {
        long balance = liveBalance.getLiveBalance(accountNumber);
        return ResponseEntity.ok()
                .cacheControl(CacheControl.noStore())
                .body(Map.of("accountNumber", accountNumber, "balance", balance));
    }
}
