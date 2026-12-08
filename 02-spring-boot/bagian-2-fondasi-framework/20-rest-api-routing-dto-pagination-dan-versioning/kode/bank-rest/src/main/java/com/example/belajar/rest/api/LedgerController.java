// File: bank-rest/src/main/java/com/example/belajar/rest/api/LedgerController.java
package com.example.belajar.rest.api;

import com.example.belajar.rest.domain.LedgerStore;
import com.example.belajar.rest.domain.LedgerStore.CursorSlice;
import com.example.belajar.rest.domain.LedgerStore.EntryType;
import com.example.belajar.rest.domain.LedgerStore.LedgerEntity;
import com.example.belajar.rest.dto.LedgerDtos;
import com.example.belajar.rest.dto.LedgerDtos.ApiErrorDto;
import com.example.belajar.rest.dto.LedgerDtos.CreateLedgerRequest;
import com.example.belajar.rest.dto.LedgerDtos.CursorPageDto;
import com.example.belajar.rest.dto.LedgerDtos.LedgerEntryV1;
import com.example.belajar.rest.dto.LedgerDtos.LedgerEntryV2;
import com.example.belajar.rest.dto.LedgerDtos.OffsetPageDto;
import java.math.BigDecimal;
import java.net.URI;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.servlet.support.ServletUriComponentsBuilder;

@RestController
@RequestMapping("/api/ledger")
public class LedgerController {

    private final LedgerStore store;

    public LedgerController(LedgerStore store) {
        this.store = store;
    }

    @GetMapping(version = "1.0")
    public ResponseEntity<Object> listOffsetV1(
            Pageable pageable,
            @RequestParam(required = false) EntryType type,
            @RequestParam(required = false) BigDecimal minAmountIdr
    ) {
        try {
            Page<LedgerEntity> page = store.queryOffset(pageable, type, minAmountIdr);
            return ResponseEntity.ok(new OffsetPageDto<>(
                    page.getContent().stream().map(LedgerDtos::toV1).toList(),
                    page.getTotalElements(),
                    page.getNumber(),
                    page.getSize(),
                    page.hasNext()
            ));
        } catch (IllegalArgumentException ex) {
            return ResponseEntity.badRequest().body(new ApiErrorDto(ex.getMessage()));
        }
    }

    @GetMapping(path = "/cursor", version = "1.0")
    public ResponseEntity<Object> listCursorV1(
            @RequestParam(required = false) String cursor,
            @RequestParam(defaultValue = "3") int limit,
            @RequestParam(required = false) EntryType type
    ) {
        try {
            CursorSlice slice = store.queryCursor(cursor, limit, type);
            return ResponseEntity.ok(new CursorPageDto<>(
                    slice.items().stream().map(LedgerDtos::toV1).toList(),
                    slice.nextCursor(),
                    slice.hasMore()
            ));
        } catch (IllegalArgumentException ex) {
            return ResponseEntity.badRequest().body(new ApiErrorDto(ex.getMessage()));
        }
    }

    @GetMapping(path = "/{entryId}", version = "1.0")
    public ResponseEntity<LedgerEntryV1> getByIdV1(@PathVariable long entryId) {
        LedgerEntity found = store.findById(entryId);
        return (found == null)
                ? ResponseEntity.notFound().build()
                : ResponseEntity.ok(LedgerDtos.toV1(found));
    }

    @GetMapping(path = "/{entryId}", version = "2.0")
    public ResponseEntity<LedgerEntryV2> getByIdV2(@PathVariable long entryId) {
        LedgerEntity found = store.findById(entryId);
        return (found == null)
                ? ResponseEntity.notFound().build()
                : ResponseEntity.ok(LedgerDtos.toV2(found));
    }

    @PostMapping(version = "1.0")
    public ResponseEntity<Object> createV1(@RequestBody CreateLedgerRequest request) {
        if (request.accountNumber() == null
                || request.accountNumber().isBlank()
                || request.amountIdr() == null
                || request.amountIdr().compareTo(BigDecimal.ZERO) <= 0) {
            return ResponseEntity.badRequest().body(new ApiErrorDto("accountNumber dan amountIdr positif wajib diisi."));
        }

        LedgerEntity created = store.create(
                request.accountNumber(),
                request.type(),
                request.amountIdr(),
                request.remarks()
        );
        URI location = ServletUriComponentsBuilder.fromCurrentRequest()
                .path("/{id}")
                .buildAndExpand(created.id())
                .toUri();

        return ResponseEntity.created(location)
                .header("X-Ledger-Version", "1.0")
                .body(LedgerDtos.toV1(created));
    }
}
