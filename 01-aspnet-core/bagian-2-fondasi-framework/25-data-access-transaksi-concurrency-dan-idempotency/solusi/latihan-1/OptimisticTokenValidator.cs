using System.Diagnostics;

static bool TryApplyMutation(int currentVersion, int expectedVersion, out int nextVersion)
{
    if (currentVersion != expectedVersion)
    {
        nextVersion = currentVersion;
        return false;
    }
    nextVersion = currentVersion + 1;
    return true;
}

Debug.Assert(TryApplyMutation(1, 1, out var vNext) && vNext == 2);
Debug.Assert(!TryApplyMutation(2, 1, out _));
Console.WriteLine("Latihan 1 OK");
