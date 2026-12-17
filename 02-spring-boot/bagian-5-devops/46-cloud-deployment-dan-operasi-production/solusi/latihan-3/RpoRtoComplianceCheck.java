public class RpoRtoComplianceCheck {
    static boolean meetsDrTarget(int rpoMinutes, int rtoMinutes) {
        return rpoMinutes <= 15 && rtoMinutes <= 60;
    }

    public static void main(String[] args) {
        assert meetsDrTarget(10, 45);
        assert !meetsDrTarget(20, 45);
        assert !meetsDrTarget(10, 90);
        System.out.println("LULUS: RpoRtoComplianceCheck");
    }
}
