public class WebFluxVsVirtualThreadAdvisor {
    static String advise(String workload) {
        return "streaming-proxy".equals(workload) ? "WEBFLUX_R2DBC" : "MVC_VIRTUAL_THREADS";
    }

    public static void main(String[] args) {
        assert "WEBFLUX_R2DBC".equals(advise("streaming-proxy"));
        assert "MVC_VIRTUAL_THREADS".equals(advise("core-transfer-jpa"));
        System.out.println("LULUS WebFluxVsVirtualThreadAdvisor");
    }
}
