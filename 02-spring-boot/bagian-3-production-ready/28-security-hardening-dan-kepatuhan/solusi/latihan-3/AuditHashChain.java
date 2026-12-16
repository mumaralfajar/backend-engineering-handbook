import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.util.ArrayList;
import java.util.HexFormat;
import java.util.List;

public final class AuditHashChain {
    record Entry(String prev, String data, String hash) {}

    private static String sha256(String input) throws Exception {
        MessageDigest md = MessageDigest.getInstance("SHA-256");
        return HexFormat.of().formatHex(md.digest(input.getBytes(StandardCharsets.UTF_8)));
    }

    public static boolean isValid(List<Entry> chain) throws Exception {
        String prev = "GENESIS";
        for (Entry e : chain) {
            if (!e.prev().equals(prev) || !sha256(e.prev() + "|" + e.data()).equals(e.hash())) {
                return false;
            }
            prev = e.hash();
        }
        return true;
    }

    public static void main(String[] args) throws Exception {
        List<Entry> chain = new ArrayList<>();
        String h1 = sha256("GENESIS|OPEN_ACCOUNT");
        chain.add(new Entry("GENESIS", "OPEN_ACCOUNT", h1));
        String h2 = sha256(h1 + "|DEPOSIT_5000000");
        chain.add(new Entry(h1, "DEPOSIT_5000000", h2));
        assert isValid(chain) : "Rantai valid harus lulus";
        chain.set(0, new Entry("GENESIS", "OPEN_ACCOUNX", h1));
        assert !isValid(chain) : "Perubahan satu karakter wajib terdeteksi";
        System.out.println("LULUS AuditHashChain");
    }
}
