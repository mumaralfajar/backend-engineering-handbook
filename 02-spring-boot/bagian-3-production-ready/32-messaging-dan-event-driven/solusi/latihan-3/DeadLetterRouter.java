import java.util.ArrayList;
import java.util.List;

public final class DeadLetterRouter {
    private final List<String> dlt = new ArrayList<>();

    public String routeFailure(String eventId, int failureCount) {
        if (failureCount >= 3) {
            dlt.add(eventId);
            return "DLT";
        }
        return "RETRY";
    }

    public static void main(String[] args) {
        DeadLetterRouter router = new DeadLetterRouter();
        assert "RETRY".equals(router.routeFailure("ev-9", 1));
        assert "RETRY".equals(router.routeFailure("ev-9", 2));
        assert "DLT".equals(router.routeFailure("ev-9", 3)) && router.dlt.size() == 1;
        System.out.println("LULUS DeadLetterRouter");
    }
}
