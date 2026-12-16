import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.ZoneOffset;

public final class DistributedJobLock {
    private String owner;
    private Instant leaseUntil = Instant.EPOCH;
    private Clock clock;

    public DistributedJobLock(Clock clock) {
        this.clock = clock;
    }

    public boolean tryAcquire(String candidate, Duration lease) {
        Instant now = Instant.now(clock);
        if (owner != null && now.isBefore(leaseUntil) && !owner.equals(candidate)) {
            return false;
        }
        owner = candidate;
        leaseUntil = now.plus(lease);
        return true;
    }

    public static void main(String[] args) {
        Instant t0 = Instant.parse("2026-06-15T16:55:00Z");
        DistributedJobLock lock = new DistributedJobLock(Clock.fixed(t0, ZoneOffset.UTC));
        assert lock.tryAcquire("pod-1", Duration.ofMinutes(5));
        assert !lock.tryAcquire("pod-2", Duration.ofMinutes(5)) : "Pod lain wajib ditolak selama lease aktif";
        lock.clock = Clock.fixed(t0.plusSeconds(301), ZoneOffset.UTC);
        assert lock.tryAcquire("pod-2", Duration.ofMinutes(5)) : "Setelah lease habis pod lain boleh mengambil lock";
        System.out.println("LULUS DistributedJobLock");
    }
}
