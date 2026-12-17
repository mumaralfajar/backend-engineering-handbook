import java.util.ArrayList;
import java.util.HashSet;
import java.util.List;
import java.util.Set;

public class RestartableEodJobRepository {
    public static void main(String[] args) {
        Set<String> completed = new HashSet<>(Set.of("AKRUAL"));
        List<String> steps = List.of("AKRUAL", "KAPITALISASI", "REKONSILIASI");
        List<String> executedOnRestart = new ArrayList<>();
        for (String step : steps) {
            if (!completed.contains(step)) {
                executedOnRestart.add(step);
                completed.add(step);
            }
        }
        assert executedOnRestart.equals(List.of("KAPITALISASI", "REKONSILIASI"));
        System.out.println("LULUS RestartableEodJobRepository");
    }
}
