public class BlockingCallDetector {
    static void checkSafe(String threadName, boolean blocking) {
        if (blocking && threadName.startsWith("reactor-http-nio")) {
            throw new IllegalStateException("BLOCKING_ON_EVENT_LOOP");
        }
    }

    public static void main(String[] args) {
        checkSafe("boundedElastic-1", true);
        boolean caught = false;
        try {
            checkSafe("reactor-http-nio-2", true);
        } catch (IllegalStateException ex) {
            caught = true;
        }
        assert caught;
        System.out.println("LULUS BlockingCallDetector");
    }
}
