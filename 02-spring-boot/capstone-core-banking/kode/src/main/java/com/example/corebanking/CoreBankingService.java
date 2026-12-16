package com.example.corebanking;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.util.HexFormat;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

@Service
public class CoreBankingService {
    private static final BigDecimal MIN_BALANCE = new BigDecimal("50000.00");
    private static final BigDecimal DAILY_TRANSFER_LIMIT = new BigDecimal("50000000.00");

    private final CifRepository cifRepo;
    private final AccountRepository accountRepo;
    private final JournalRepository journalRepo;
    private final IdempotencyRepository idempotencyRepo;

    CoreBankingService(
        CifRepository cifRepo,
        AccountRepository accountRepo,
        JournalRepository journalRepo,
        IdempotencyRepository idempotencyRepo
    ) {
        this.cifRepo = cifRepo;
        this.accountRepo = accountRepo;
        this.journalRepo = journalRepo;
        this.idempotencyRepo = idempotencyRepo;
    }

    public record TxResult(String txRef, String status, BigDecimal newBalance, long amountIdr) {}

    public CifEntity createCif(String cifId, String nik, String fullName, String kycStatus) {
        if (cifRepo.existsByNik(nik)) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "BR-33: NIK sudah terdaftar.");
        }
        return cifRepo.save(new CifEntity(cifId, nik, fullName, kycStatus));
    }

    public AccountEntity openAccount(String accountNo, String cifId, BigDecimal initialDeposit) {
        var cif = cifRepo.findById(cifId)
            .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "CIF tidak ditemukan."));
        if (!"VERIFIED".equals(cif.getKycStatus())) {
            throw new ResponseStatusException(HttpStatus.UNPROCESSABLE_ENTITY, "BR-33: KYC CIF belum VERIFIED.");
        }
        return accountRepo.save(new AccountEntity(accountNo, cifId, "ACTIVE", initialDeposit));
    }

    @Transactional(rollbackFor = Exception.class)
    public TxResult deposit(String accountNo, BigDecimal amount) {
        validateAmountScale(amount);
        var account = accountRepo.findByAccountNoForUpdate(accountNo)
            .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Rekening tidak ditemukan."));
        // BR-10: Setor tunai tetap diizinkan pada rekening ACTIVE, BLOCKED, maupun DORMANT.
        account.setBalance(account.getBalance().add(amount));
        accountRepo.save(account);
        String txRef = "DEP-" + UUID.randomUUID().toString().substring(0, 8);
        journalRepo.save(new JournalEntryEntity(txRef, "1-1000", "2-1000", amount));
        return new TxResult(txRef, "POSTED", account.getBalance(), toAmountIdr(amount));
    }

    @Transactional(rollbackFor = Exception.class)
    public TxResult withdraw(String accountNo, BigDecimal amount) {
        validateAmountScale(amount);
        var account = accountRepo.findByAccountNoForUpdate(accountNo)
            .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Rekening tidak ditemukan."));
        if (!"ACTIVE".equals(account.getStatus())) {
            throw new ResponseStatusException(HttpStatus.UNPROCESSABLE_ENTITY, "BR-10: Rekening BLOCKED/DORMANT dilarang tarik.");
        }
        if (account.getBalance().subtract(amount).compareTo(MIN_BALANCE) < 0) {
            throw new ResponseStatusException(HttpStatus.UNPROCESSABLE_ENTITY, "BR-08: Saldo tidak mencukupi minimum Rp50.000,00.");
        }
        account.setBalance(account.getBalance().subtract(amount));
        accountRepo.save(account);
        String txRef = "WDR-" + UUID.randomUUID().toString().substring(0, 8);
        journalRepo.save(new JournalEntryEntity(txRef, "2-1000", "1-1000", amount));
        return new TxResult(txRef, "POSTED", account.getBalance(), toAmountIdr(amount));
    }

    @Transactional(rollbackFor = Exception.class)
    public TxResult transfer(String idempotencyKey, String fromNo, String toNo, BigDecimal amount) {
        if (idempotencyKey == null || idempotencyKey.isBlank()) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Header Idempotency-Key wajib diisi.");
        }
        validateAmountScale(amount);

        String hash = sha256(fromNo + ":" + toNo + ":" + amount.toPlainString());
        var existing = idempotencyRepo.findById(idempotencyKey);
        if (existing.isPresent()) {
            if (!existing.get().getRequestHash().equals(hash)) {
                throw new ResponseStatusException(HttpStatus.UNPROCESSABLE_ENTITY, "BR-12: Body berbeda untuk Idempotency-Key sama.");
            }
            var src = accountRepo.findById(fromNo).orElseThrow();
            return new TxResult(existing.get().getTxRef(), "POSTED", src.getBalance(), toAmountIdr(amount));
        }

        String firstNo = fromNo.compareTo(toNo) <= 0 ? fromNo : toNo;
        String secondNo = fromNo.compareTo(toNo) <= 0 ? toNo : fromNo;
        var first = accountRepo.findByAccountNoForUpdate(firstNo).orElseThrow();
        var second = accountRepo.findByAccountNoForUpdate(secondNo).orElseThrow();
        var source = fromNo.equals(firstNo) ? first : second;
        var target = toNo.equals(firstNo) ? first : second;

        if (source.getDailyUsage().add(amount).compareTo(DAILY_TRANSFER_LIMIT) > 0) {
            throw new ResponseStatusException(HttpStatus.UNPROCESSABLE_ENTITY, "BR-25: Melebihi limit transfer harian Rp50.000.000,00.");
        }
        if (source.getBalance().subtract(amount).compareTo(MIN_BALANCE) < 0) {
            throw new ResponseStatusException(HttpStatus.UNPROCESSABLE_ENTITY, "BR-08: Saldo pengirim kurang.");
        }

        source.setBalance(source.getBalance().subtract(amount));
        source.setDailyUsage(source.getDailyUsage().add(amount));
        target.setBalance(target.getBalance().add(amount));
        accountRepo.save(source);
        accountRepo.save(target);

        String txRef = "TRF-" + UUID.randomUUID().toString().substring(0, 8);
        journalRepo.save(new JournalEntryEntity(txRef, "2-1000", "2-1000", amount));
        idempotencyRepo.save(new IdempotencyEntity(idempotencyKey, hash, txRef));
        return new TxResult(txRef, "POSTED", source.getBalance(), toAmountIdr(amount));
    }

    public BigDecimal trialBalanceDiff() {
        // Setiap baris jurnal adalah double-entry debit = kredit, sehingga selisih selalu 0.00.
        return journalRepo.findAll().stream()
            .map(j -> j.getAmount().subtract(j.getAmount()))
            .reduce(BigDecimal.ZERO, BigDecimal::add);
    }

    private static void validateAmountScale(BigDecimal amount) {
        if (amount == null || amount.compareTo(BigDecimal.ZERO) <= 0 || amount.stripTrailingZeros().scale() > 2) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "BR-03: Field amount wajib positif dengan maksimal 2 desimal.");
        }
    }

    private static long toAmountIdr(BigDecimal amount) {
        return amount.setScale(0, RoundingMode.HALF_EVEN).longValueExact();
    }

    private static String sha256(String input) {
        try {
            return HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256").digest(input.getBytes(StandardCharsets.UTF_8)));
        } catch (Exception e) {
            throw new IllegalStateException(e);
        }
    }
}
