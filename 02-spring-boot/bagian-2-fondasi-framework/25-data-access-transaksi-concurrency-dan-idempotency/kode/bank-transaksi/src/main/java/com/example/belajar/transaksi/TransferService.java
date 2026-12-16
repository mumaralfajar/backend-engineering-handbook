package com.example.belajar.transaksi;

import java.math.BigDecimal;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.util.HexFormat;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

@Service
public class TransferService {
    private final RekeningRepository rekeningRepo;
    private final IdempotencyRepository idempotencyRepo;

    public TransferService(RekeningRepository rekeningRepo, IdempotencyRepository idempotencyRepo) {
        this.rekeningRepo = rekeningRepo;
        this.idempotencyRepo = idempotencyRepo;
    }

    public record TransferRequest(String fromId, String toId, BigDecimal amount) {}
    public record TransferResponse(String status, String fromId, String toId, BigDecimal amount) {}

    @Transactional(rollbackFor = Exception.class)
    public TransferResponse transfer(String idempotencyKey, TransferRequest req) {
        if (idempotencyKey == null || idempotencyKey.isBlank()) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Header Idempotency-Key wajib diisi.");
        }
        if (req.amount() == null || req.amount().compareTo(BigDecimal.ZERO) <= 0 || req.fromId().equals(req.toId())) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Parameter transfer tidak valid.");
        }

        String hash = sha256(req.fromId() + ":" + req.toId() + ":" + req.amount().toPlainString());
        var existing = idempotencyRepo.findById(idempotencyKey);
        if (existing.isPresent()) {
            if (!existing.get().getRequestHash().equals(hash)) {
                throw new ResponseStatusException(HttpStatus.CONFLICT, "Idempotency-Key sudah dipakai untuk payload berbeda.");
            }
            return new TransferResponse("REPLAYED", req.fromId(), req.toId(), req.amount());
        }

        String firstId = req.fromId().compareTo(req.toId()) <= 0 ? req.fromId() : req.toId();
        String secondId = req.fromId().compareTo(req.toId()) <= 0 ? req.toId() : req.fromId();

        RekeningEntity first = rekeningRepo.findByIdForUpdate(firstId)
            .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Rekening tidak ditemukan: " + firstId));
        RekeningEntity second = rekeningRepo.findByIdForUpdate(secondId)
            .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Rekening tidak ditemukan: " + secondId));

        RekeningEntity source = req.fromId().equals(firstId) ? first : second;
        RekeningEntity target = req.toId().equals(firstId) ? first : second;

        if (source.getSaldo().compareTo(req.amount()) < 0) {
            throw new ResponseStatusException(HttpStatus.UNPROCESSABLE_ENTITY, "Saldo rekening pengirim tidak mencukupi.");
        }

        source.debit(req.amount());
        target.credit(req.amount());
        rekeningRepo.save(source);
        rekeningRepo.save(target);

        idempotencyRepo.save(new IdempotencyRecordEntity(idempotencyKey, hash, "POSTED"));
        return new TransferResponse("POSTED", req.fromId(), req.toId(), req.amount());
    }

    private static String sha256(String input) {
        try {
            byte[] digest = MessageDigest.getInstance("SHA-256").digest(input.getBytes(StandardCharsets.UTF_8));
            return HexFormat.of().formatHex(digest);
        } catch (Exception e) {
            throw new IllegalStateException(e);
        }
    }
}
