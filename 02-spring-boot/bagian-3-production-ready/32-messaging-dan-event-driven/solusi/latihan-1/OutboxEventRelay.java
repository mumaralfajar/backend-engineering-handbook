import java.util.ArrayList;
import java.util.List;

public final class OutboxEventRelay {
    static final class Record {
        final String id;
        String status = "PENDING";
        Record(String id) { this.id = id; }
    }

    public static int publishPending(List<Record> rows) {
        int count = 0;
        for (Record r : rows) {
            if ("PENDING".equals(r.status)) {
                r.status = "PUBLISHED";
                count++;
            }
        }
        return count;
    }

    public static void main(String[] args) {
        List<Record> rows = new ArrayList<>(List.of(new Record("ev-1"), new Record("ev-2")));
        assert publishPending(rows) == 2;
        assert publishPending(rows) == 0 : "Event yang sudah PUBLISHED tidak boleh dikirim ulang";
        System.out.println("LULUS OutboxEventRelay");
    }
}
