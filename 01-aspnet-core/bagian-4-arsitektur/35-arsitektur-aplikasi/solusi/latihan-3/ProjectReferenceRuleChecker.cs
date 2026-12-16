using System.Diagnostics;

var rules = new ProjectGraph();
rules.AddReference("MiniErp.Api", "MiniErp.Application");
rules.AddReference("MiniErp.Infrastructure", "MiniErp.Application");
rules.AddReference("MiniErp.Application", "MiniErp.Domain");

Debug.Assert(IsCleanArchitectureValid(rules));

rules.AddReference("MiniErp.Domain", "MiniErp.Infrastructure");
Debug.Assert(!IsCleanArchitectureValid(rules));
Console.WriteLine("LULUS: ProjectReferenceRuleChecker");

static bool IsCleanArchitectureValid(ProjectGraph graph)
{
    if (graph.References("MiniErp.Domain").Any(r => r is "MiniErp.Infrastructure" or "MiniErp.Api"))
    {
        return false;
    }
    if (graph.References("MiniErp.Application").Any(r => r is "MiniErp.Infrastructure" or "MiniErp.Api"))
    {
        return false;
    }
    return true;
}

sealed class ProjectGraph
{
    private readonly Dictionary<string, List<string>> _refs = new();
    public void AddReference(string from, string to)
    {
        if (!_refs.TryGetValue(from, out var list))
        {
            list = [];
            _refs[from] = list;
        }
        list.Add(to);
    }
    public IReadOnlyList<string> References(string project) => _refs.GetValueOrDefault(project, []);
}
