public class HikariPoolAdvisor {
    static int recommendPoolSize(int cpuCores) {
        if (cpuCores <= 0) {
            throw new IllegalArgumentException("Jumlah CPU core harus positif");
        }
        return Math.min(Math.max(4, cpuCores * 2 + 2), 20);
    }

    public static void main(String[] args) {
        assert recommendPoolSize(2) == 6;
        assert recommendPoolSize(8) == 18;
        assert recommendPoolSize(32) == 20 : "Tidak boleh melewati cap 20 koneksi Bank Kenari";
        System.out.println("LULUS: HikariPoolAdvisor");
    }
}
