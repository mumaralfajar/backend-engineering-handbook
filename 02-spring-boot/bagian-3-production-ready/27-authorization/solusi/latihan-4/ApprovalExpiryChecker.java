import java.time.LocalDate;

public final class ApprovalExpiryChecker {
    public static String resolveStatus(LocalDate businessDate, LocalDate currentDate, String currentStatus) {
        if ("PENDING_APPROVAL".equals(currentStatus) && currentDate.isAfter(businessDate)) {
            return "EXPIRED";
        }
        return currentStatus;
    }

    public static void main(String[] args) {
        LocalDate day1 = LocalDate.of(2026, 6, 15);
        LocalDate day2 = LocalDate.of(2026, 6, 16);
        assert "PENDING_APPROVAL".equals(resolveStatus(day1, day1, "PENDING_APPROVAL"));
        assert "EXPIRED".equals(resolveStatus(day1, day2, "PENDING_APPROVAL"));
        assert "POSTED".equals(resolveStatus(day1, day2, "POSTED"));
        System.out.println("LULUS ApprovalExpiryChecker");
    }
}
