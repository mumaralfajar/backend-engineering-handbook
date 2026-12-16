import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.concurrent.atomic.AtomicInteger;

public class GraphQlBatchLoader {
    record Account(String number, String cifId) {}
    record Customer(String cifId, String name) {}

    public static void main(String[] args) {
        AtomicInteger queryCount = new AtomicInteger(0);

        // Query 1: ambil 10 rekening
        queryCount.incrementAndGet();
        List<Account> accounts = List.of(
                new Account("9010000017", "CIF-1"), new Account("9010000025", "CIF-1"),
                new Account("9020000015", "CIF-2"), new Account("9030000013", "CIF-3")
        );

        // Query 2: @BatchMapping ambil seluruh customer sekaligus
        queryCount.incrementAndGet();
        Set<String> cifIds = Set.copyOf(accounts.stream().map(Account::cifId).toList());
        Map<String, Customer> customerMap = new HashMap<>();
        for (String id : cifIds) {
            customerMap.put(id, new Customer(id, "Nasabah " + id));
        }

        assert queryCount.get() <= 2 : "Terjadi N+1 query!";
        assert customerMap.get(accounts.getFirst().cifId()).name().equals("Nasabah CIF-1");
        System.out.println("LULUS: GraphQlBatchLoader");
    }
}
