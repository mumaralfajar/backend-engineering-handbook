public class ChunkProcessorEngine {
    static int countCommits(int totalItems, int chunkSize) {
        if (totalItems == 0) return 0;
        return (totalItems + chunkSize - 1) / chunkSize;
    }

    public static void main(String[] args) {
        assert countCommits(1250, 500) == 3;
        assert countCommits(1000, 500) == 2;
        System.out.println("LULUS ChunkProcessorEngine");
    }
}
