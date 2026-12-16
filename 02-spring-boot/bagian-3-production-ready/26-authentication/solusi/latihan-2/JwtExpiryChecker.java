import java.time.Clock;
import java.time.Instant;
import java.time.ZoneOffset;

public final class JwtExpiryChecker {
    public static boolean isExpired(long expEpochSec, Clock clock) {
        return clock.instant().getEpochSecond() >= expEpochSec;
    }

    public static void main(String[] args) {
        Instant base = Instant.parse("2026-12-10T09:00:00Z");
        long exp = base.getEpochSecond() + 900; // 15 menit
        assert !isExpired(exp, Clock.fixed(base.plusSeconds(600), ZoneOffset.UTC));
        assert isExpired(exp, Clock.fixed(base.plusSeconds(900), ZoneOffset.UTC));
        System.out.println("LULUS JwtExpiryChecker");
    }
}
