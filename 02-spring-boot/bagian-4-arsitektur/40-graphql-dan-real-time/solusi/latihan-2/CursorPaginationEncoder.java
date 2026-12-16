import java.nio.charset.StandardCharsets;
import java.util.Base64;
import java.util.List;

public class CursorPaginationEncoder {
    record Page(List<String> items, String nextCursor) {}

    static String encode(int index) {
        return Base64.getEncoder().encodeToString(("idx:" + index).getBytes(StandardCharsets.UTF_8));
    }

    static int decode(String cursor) {
        if (cursor == null || cursor.isBlank()) {
            return 0;
        }
        String raw = new String(Base64.getDecoder().decode(cursor), StandardCharsets.UTF_8);
        return Integer.parseInt(raw.replace("idx:", ""));
    }

    static Page paginate(List<String> source, int first, String after) {
        int start = decode(after);
        int end = Math.min(start + first, source.size());
        List<String> slice = source.subList(start, end);
        String next = end < source.size() ? encode(end) : null;
        return new Page(slice, next);
    }

    public static void main(String[] args) {
        List<String> entries = List.of("J1", "J2", "J3", "J4", "J5");
        Page p1 = paginate(entries, 2, null);
        assert p1.items().equals(List.of("J1", "J2"));
        assert p1.nextCursor() != null;

        Page p2 = paginate(entries, 2, p1.nextCursor());
        assert p2.items().equals(List.of("J3", "J4"));
        System.out.println("LULUS: CursorPaginationEncoder");
    }
}
