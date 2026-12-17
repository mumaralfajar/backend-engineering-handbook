public class ImageSizeBudgetGuard {
    static boolean withinBudgetMb(double actualSizeMb, double maxSizeMb) {
        return actualSizeMb > 0 && actualSizeMb <= maxSizeMb;
    }

    public static void main(String[] args) {
        assert withinBudgetMb(285.4, 350.0);
        assert !withinBudgetMb(410.0, 350.0);
        System.out.println("LULUS: ImageSizeBudgetGuard");
    }
}
