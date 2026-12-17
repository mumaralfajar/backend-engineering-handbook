using System.Diagnostics;

Debug.Assert(IsDockerIgnoreValid("bin/\nobj/\n.git/\n.env\n"));
Debug.Assert(!IsDockerIgnoreValid("bin/\n"));
Console.WriteLine("LULUS: DockerIgnoreValidator");

static bool IsDockerIgnoreValid(string text)
{
    var lines = text.Split('\n', StringSplitOptions.RemoveEmptyEntries | StringSplitOptions.TrimEntries);
    return new[] { "bin/", "obj/", ".git/", ".env" }.All(lines.Contains);
}
