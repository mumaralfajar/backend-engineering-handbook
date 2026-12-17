import java.util.ArrayDeque;
import java.util.ArrayList;
import java.util.List;
import java.util.Queue;

public class BackpressureDemandBuffer {
    private final Queue<String> queue = new ArrayDeque<>();

    void publishAll(List<String> items) {
        queue.addAll(items);
    }

    List<String> request(int n) {
        List<String> out = new ArrayList<>();
        for (int i = 0; i < n && !queue.isEmpty(); i++) {
            out.add(queue.poll());
        }
        return out;
    }

    public static void main(String[] args) {
        var buf = new BackpressureDemandBuffer();
        buf.publishAll(List.of("1", "2", "3", "4"));
        assert buf.request(2).equals(List.of("1", "2"));
        assert buf.request(5).equals(List.of("3", "4"));
        System.out.println("LULUS BackpressureDemandBuffer");
    }
}
