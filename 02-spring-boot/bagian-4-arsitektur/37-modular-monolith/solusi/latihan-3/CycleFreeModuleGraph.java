import java.util.HashMap;
import java.util.List;
import java.util.Map;

public class CycleFreeModuleGraph {
    enum State { UNVISITED, VISITING, VISITED }

    static boolean hasCycle(Map<String, List<String>> graph) {
        Map<String, State> state = new HashMap<>();
        for (String node : graph.keySet()) {
            if (state.getOrDefault(node, State.UNVISITED) == State.UNVISITED && dfs(node, graph, state)) {
                return true;
            }
        }
        return false;
    }

    private static boolean dfs(String node, Map<String, List<String>> graph, Map<String, State> state) {
        state.put(node, State.VISITING);
        for (String next : graph.getOrDefault(node, List.of())) {
            State nextState = state.getOrDefault(next, State.UNVISITED);
            if (nextState == State.VISITING || (nextState == State.UNVISITED && dfs(next, graph, state))) {
                return true;
            }
        }
        state.put(node, State.VISITED);
        return false;
    }

    public static void main(String[] args) {
        Map<String, List<String>> acyclic = Map.of(
                "transaction", List.of("account", "shared"),
                "account", List.of("shared"),
                "shared", List.of()
        );
        Map<String, List<String>> cyclic = Map.of(
                "transaction", List.of("account"),
                "account", List.of("transaction")
        );
        assert !hasCycle(acyclic);
        assert hasCycle(cyclic);
        System.out.println("LULUS: CycleFreeModuleGraph");
    }
}
