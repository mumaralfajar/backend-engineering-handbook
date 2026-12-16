import java.util.ArrayList;
import java.util.List;
import java.util.function.Consumer;

public class SseApprovalHub {
    private final List<Consumer<String>> subscribers = new ArrayList<>();

    public void register(Consumer<String> subscriber) {
        subscribers.add(subscriber);
    }

    public void unregister(Consumer<String> subscriber) {
        subscribers.remove(subscriber);
    }

    public int publish(String payload) {
        int delivered = 0;
        for (Consumer<String> sub : List.copyOf(subscribers)) {
            sub.accept(payload);
            delivered++;
        }
        return delivered;
    }

    public static void main(String[] args) {
        SseApprovalHub hub = new SseApprovalHub();
        List<String> received = new ArrayList<>();
        Consumer<String> s1 = received::add;
        Consumer<String> s2 = received::add;

        hub.register(s1);
        hub.register(s2);
        assert hub.publish("APR-901") == 2;
        hub.unregister(s2);
        assert hub.publish("APR-902") == 1;
        assert received.size() == 3;
        System.out.println("LULUS: SseApprovalHub");
    }
}
