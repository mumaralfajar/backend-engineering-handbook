import java.time.DayOfWeek;
import java.time.LocalDate;

public final class EodBusinessDateRoller {
    public static LocalDate nextBusinessDate(LocalDate current) {
        LocalDate next = current.plusDays(1);
        while (next.getDayOfWeek() == DayOfWeek.SATURDAY || next.getDayOfWeek() == DayOfWeek.SUNDAY) {
            next = next.plusDays(1);
        }
        return next;
    }

    public static void main(String[] args) {
        LocalDate friday = LocalDate.of(2026, 6, 19);
        assert nextBusinessDate(friday).equals(LocalDate.of(2026, 6, 22)) : "Jumat harus roll ke Senin";
        System.out.println("LULUS EodBusinessDateRoller");
    }
}
