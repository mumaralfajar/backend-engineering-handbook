public class JcmdDiagnosticPlanner {
    static String plan(String symptom) {
        return switch (symptom) {
            case "memory-leak" -> "GC.heap_dump";
            case "deadlock" -> "Thread.print";
            default -> "JFR.start";
        };
    }

    public static void main(String[] args) {
        assert "GC.heap_dump".equals(plan("memory-leak"));
        assert "Thread.print".equals(plan("deadlock"));
        assert "JFR.start".equals(plan("cpu-spike"));
        System.out.println("LULUS JcmdDiagnosticPlanner");
    }
}
