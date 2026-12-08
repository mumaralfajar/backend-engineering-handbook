// File: src/Belajar.PipelineApi/Filters/ActorHeader.cs
using System.Text.RegularExpressions;

namespace Belajar.PipelineApi.Filters;

// Identitas sementara untuk M1 (header X-Demo-User). Ini BUKAN autentikasi:
// siapa pun bisa mengisinya. Modul security menggantinya dengan token.
public static partial class ActorHeader
{
    public const string Name = "X-Demo-User";
    public const string ErrorTitle = "Header X-Demo-User wajib berisi nama pengguna yang valid.";

    [GeneratedRegex(@"\A[a-z]{2,30}(\.[a-z]{2,30})?\z")]
    private static partial Regex UserNamePattern();

    public static bool TryRead(IHeaderDictionary headers, out string userName)
    {
        var values = headers[Name];
        userName = values.Count == 1 ? values[0] ?? "" : "";
        return UserNamePattern().IsMatch(userName);
    }
}

public sealed class ActorContext
{
    public string UserName { get; private set; } = "";

    public void Set(string userName) => UserName = userName;
}
