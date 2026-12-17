import java.util.List;
import java.util.Map;
import java.util.stream.Collectors;

public class BranchPartitionPlanner {
    record Account(String id, String branch) {}

    public static void main(String[] args) {
        var list = List.of(
                new Account("A1", "JKT"),
                new Account("A2", "BDG"),
                new Account("A3", "JKT"));
        Map<String, List<Account>> partitions = list.stream().collect(Collectors.groupingBy(Account::branch));
        assert partitions.get("JKT").size() == 2;
        assert partitions.get("BDG").size() == 1;
        System.out.println("LULUS BranchPartitionPlanner");
    }
}
