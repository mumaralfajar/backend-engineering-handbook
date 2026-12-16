package com.example.belajar.authz;

import org.springframework.stereotype.Service;

import java.time.Clock;
import java.time.LocalDate;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.ConcurrentHashMap;

@Service
public class ApprovalWorkflowService {
    public static final long DEPOSIT_THRESHOLD = 100_000_000L;
    public static final long TRANSFER_THRESHOLD = 25_000_000L;

    public enum TxType { DEPOSIT, TRANSFER_DEBIT }
    public enum Status { POSTED, PENDING_APPROVAL, EXPIRED }

    public record ApprovalItem(
            String id,
            TxType type,
            long amount,
            String branchCode,
            String makerSub,
            boolean holdPlaced,
            LocalDate businessDate,
            Status status,
            String checkerSub
    ) {}

    private final Clock clock;
    private final Map<String, ApprovalItem> store = new ConcurrentHashMap<>();
    private final Map<String, Long> productLimits = new ConcurrentHashMap<>(Map.of("TAB-KENARI", 50_000_000L));

    public ApprovalWorkflowService() {
        this(Clock.systemUTC());
    }

    public ApprovalWorkflowService(Clock clock) {
        this.clock = clock;
    }

    public long updateProductLimit(String actorRole, String productCode, long newLimit) {
        if (!"BACK_OFFICE".equals(actorRole)) {
            throw new SecurityException("Hanya BACK_OFFICE yang boleh mengubah parameter produk");
        }
        productLimits.put(productCode, newLimit);
        return newLimit;
    }

    public ApprovalItem submitTransaction(String makerSub, String makerRole, String branchCode, TxType type, long amount) {
        if (!"TELLER".equals(makerRole) && !"SUPERVISOR".equals(makerRole)) {
            throw new SecurityException("Role tidak berwenang mengajukan transaksi cabang");
        }
        boolean needsApproval = (type == TxType.DEPOSIT && amount > DEPOSIT_THRESHOLD)
                || (type == TxType.TRANSFER_DEBIT && amount > TRANSFER_THRESHOLD);
        String id = UUID.randomUUID().toString();
        boolean holdPlaced = needsApproval && type == TxType.TRANSFER_DEBIT;
        Status status = needsApproval ? Status.PENDING_APPROVAL : Status.POSTED;
        ApprovalItem item = new ApprovalItem(
                id, type, amount, branchCode, makerSub, holdPlaced, LocalDate.now(clock), status, null
        );
        store.put(id, item);
        return item;
    }

    public ApprovalItem approve(String id, String checkerSub, String checkerRole, String checkerBranch) {
        ApprovalItem item = store.get(id);
        if (item == null) {
            throw new IllegalArgumentException("Pengajuan approval tidak ditemukan");
        }
        if (!"SUPERVISOR".equals(checkerRole)) {
            throw new SecurityException("Hanya SUPERVISOR yang dapat menyetujui transaksi");
        }
        if (item.makerSub().equals(checkerSub)) {
            throw new SecurityException("Maker tidak boleh menyetujui pengajuannya sendiri");
        }
        if (!item.branchCode().equals(checkerBranch)) {
            throw new SecurityException("Supervisor berbeda cabang tidak diizinkan menyetujui");
        }
        LocalDate today = LocalDate.now(clock);
        if (today.isAfter(item.businessDate())) {
            ApprovalItem expired = new ApprovalItem(
                    item.id(), item.type(), item.amount(), item.branchCode(),
                    item.makerSub(), false, item.businessDate(), Status.EXPIRED, null
            );
            store.put(id, expired);
            throw new IllegalStateException("Pengajuan sudah kedaluwarsa melewati EOD");
        }
        ApprovalItem posted = new ApprovalItem(
                item.id(), item.type(), item.amount(), item.branchCode(),
                item.makerSub(), false, item.businessDate(), Status.POSTED, checkerSub
        );
        store.put(id, posted);
        return posted;
    }
}
