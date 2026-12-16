import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.ZoneOffset;

public final class PresignedUrlSigner {
    public static long issueExpiry(Clock clock) {
        return Instant.now(clock).plus(Duration.ofMinutes(15)).getEpochSecond();
    }

    public static boolean isValidAt(Clock clock, long expiryEpochSec) {
        return Instant.now(clock).getEpochSecond() <= expiryEpochSec;
    }

    public static void main(String[] args) {
        Instant t0 = Instant.parse("2026-06-30T17:00:00Z");
        long exp = issueExpiry(Clock.fixed(t0, ZoneOffset.UTC));
        assert isValidAt(Clock.fixed(t0.plusSeconds(899), ZoneOffset.UTC), exp);
        assert !isValidAt(Clock.fixed(t0.plusSeconds(901), ZoneOffset.UTC), exp);
        System.out.println("LULUS PresignedUrlSigner");
    }
}
