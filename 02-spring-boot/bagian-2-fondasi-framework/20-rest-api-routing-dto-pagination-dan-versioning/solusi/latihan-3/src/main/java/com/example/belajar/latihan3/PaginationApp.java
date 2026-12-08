package com.example.belajar.latihan3;

import java.math.BigDecimal;
import java.nio.charset.StandardCharsets;
import java.util.Base64;
import java.util.List;
import org.springframework.boot.autoconfigure.SpringBootApplication;
import org.springframework.context.annotation.Configuration;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Pageable;
import org.springframework.data.web.PageableHandlerMethodArgumentResolver;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.method.support.HandlerMethodArgumentResolver;
import org.springframework.web.servlet.config.annotation.WebMvcConfigurer;

@SpringBootApplication
public class PaginationApp {
}

@Configuration
class PageableConfig implements WebMvcConfigurer {
    @Override
    public void addArgumentResolvers(List<HandlerMethodArgumentResolver> resolvers) {
        PageableHandlerMethodArgumentResolver resolver = new PageableHandlerMethodArgumentResolver();
        resolver.setMaxPageSize(20);
        resolver.setFallbackPageable(PageRequest.of(0, 2));
        resolvers.add(resolver);
    }
}

@RestController
@RequestMapping("/api/mutations")
class MutationController {

    record MutationItem(long id, BigDecimal amountIdr) {
    }

    record OffsetOut(List<MutationItem> items, int page, int size) {
    }

    record CursorOut(List<MutationItem> items, String nextCursor, boolean hasMore) {
    }

    private final List<MutationItem> seed = List.of(
            new MutationItem(1L, new BigDecimal("10000.00")),
            new MutationItem(2L, new BigDecimal("20000.00")),
            new MutationItem(3L, new BigDecimal("30000.00")),
            new MutationItem(4L, new BigDecimal("40000.00")),
            new MutationItem(5L, new BigDecimal("50000.00"))
    );

    @GetMapping("/offset")
    OffsetOut offset(Pageable pageable) {
        int start = Math.min((int) pageable.getOffset(), seed.size());
        int end = Math.min(start + pageable.getPageSize(), seed.size());
        return new OffsetOut(seed.subList(start, end), pageable.getPageNumber(), pageable.getPageSize());
    }

    @GetMapping("/cursor")
    CursorOut cursor(@RequestParam(required = false) String cursor, @RequestParam(defaultValue = "3") int limit) {
        long afterId = (cursor == null || cursor.isBlank())
                ? 0L
                : Long.parseLong(new String(Base64.getUrlDecoder().decode(cursor), StandardCharsets.UTF_8));
        int bounded = Math.clamp(limit, 1, 20);
        List<MutationItem> fetched = seed.stream().filter(x -> x.id() > afterId).limit(bounded + 1L).toList();
        boolean hasMore = fetched.size() > bounded;
        List<MutationItem> items = hasMore ? fetched.subList(0, bounded) : fetched;
        String next = hasMore
                ? Base64.getUrlEncoder().withoutPadding()
                        .encodeToString(Long.toString(items.getLast().id()).getBytes(StandardCharsets.UTF_8))
                : null;
        return new CursorOut(items, next, hasMore);
    }
}
