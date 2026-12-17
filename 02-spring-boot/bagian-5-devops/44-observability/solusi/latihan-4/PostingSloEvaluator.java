public class PostingSloEvaluator {
    static boolean meetsSlo(double successPct, double p95Ms) {
        return successPct >= 99.5 && p95Ms <= 300.0;
    }

    public static void main(String[] args) {
        assert meetsSlo(99.7, 150.0);
        assert !meetsSlo(99.2, 150.0);
        assert !meetsSlo(99.8, 350.0);
        System.out.println("LULUS: PostingSloEvaluator");
    }
}
