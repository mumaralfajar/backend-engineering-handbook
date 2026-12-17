import java.util.List;

public class SopVectorRetriever {
    record Chunk(String docId, double[] vec) {}

    static double cosine(double[] a, double[] b) {
        double dot = a[0] * b[0] + a[1] * b[1];
        double na = Math.hypot(a[0], a[1]);
        double nb = Math.hypot(b[0], b[1]);
        return (na > 0 && nb > 0) ? dot / (na * nb) : 0.0;
    }

    public static void main(String[] args) {
        var chunks = List.of(
                new Chunk("sop-tabungan.md", new double[] {1.0, 0.0}),
                new Chunk("sop-deposito.md", new double[] {0.0, 1.0}));
        var best = chunks.stream()
                .filter(c -> cosine(new double[] {1.0, 0.0}, c.vec()) >= 0.8)
                .map(Chunk::docId)
                .toList();
        assert best.equals(List.of("sop-tabungan.md"));
        System.out.println("LULUS SopVectorRetriever");
    }
}
