using System.Diagnostics;

var acyclic = new Dictionary<string, string[]>
{
    ["Sales"] = ["Inventory", "Shared"],
    ["Inventory"] = ["Shared"],
    ["Shared"] = []
};
var cyclic = new Dictionary<string, string[]>
{
    ["Sales"] = ["Inventory"],
    ["Inventory"] = ["Sales"]
};

Debug.Assert(!HasCycle(acyclic));
Debug.Assert(HasCycle(cyclic));
Console.WriteLine("LULUS: ModuleCycleDetector");

static bool HasCycle(Dictionary<string, string[]> graph)
{
    var state = new Dictionary<string, int>(); // 0=unvisited, 1=visiting, 2=visited
    foreach (var node in graph.Keys)
    {
        if (state.GetValueOrDefault(node) == 0 && Dfs(node, graph, state)) return true;
    }
    return false;
}

static bool Dfs(string node, Dictionary<string, string[]> graph, Dictionary<string, int> state)
{
    state[node] = 1;
    foreach (var next in graph.GetValueOrDefault(node, []))
    {
        int s = state.GetValueOrDefault(next);
        if (s == 1 || (s == 0 && Dfs(next, graph, state))) return true;
    }
    state[node] = 2;
    return false;
}
