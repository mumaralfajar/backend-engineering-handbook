public class ActuatorProbeValidator {
    static boolean isValid(String liveness, String readiness, int graceSec) {
        return "/actuator/health/liveness".equals(liveness)
                && "/actuator/health/readiness".equals(readiness)
                && graceSec >= 30;
    }

    public static void main(String[] args) {
        assert isValid("/actuator/health/liveness", "/actuator/health/readiness", 30);
        assert !isValid("/actuator/health", "/actuator/health", 10);
        System.out.println("LULUS: ActuatorProbeValidator");
    }
}
