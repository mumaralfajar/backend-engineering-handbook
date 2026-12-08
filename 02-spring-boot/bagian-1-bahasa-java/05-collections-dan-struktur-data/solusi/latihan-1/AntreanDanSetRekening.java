import java.util.ArrayDeque;
import java.util.Deque;
import java.util.HashSet;
import java.util.List;
import java.util.Set;
import java.util.TreeSet;

public class AntreanDanSetRekening {
    public static void main(String[] args) {
        Deque<String> fifo = new ArrayDeque<>();
        fifo.offer("NAS-01");
        fifo.offer("NAS-02");
        fifo.offer("NAS-03");
        String pertama = fifo.poll();

        Deque<String> lifo = new ArrayDeque<>();
        lifo.push("BATAL-1");
        lifo.push("BATAL-2");
        String terakhir = lifo.pop();

        List<String> mentah = List.of("1001-C", "1001-A", "1001-B", "1001-A");
        Set<String> hash = new HashSet<>(mentah);
        TreeSet<String> urut = new TreeSet<>(hash);

        System.out.println("FIFO=" + pertama + " | LIFO=" + terakhir);
        System.out.println("TreeSet urut=" + urut);
    }
}
