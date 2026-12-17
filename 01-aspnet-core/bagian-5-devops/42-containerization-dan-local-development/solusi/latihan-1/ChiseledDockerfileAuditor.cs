using System.Diagnostics;

string valid = "FROM mcr.microsoft.com/dotnet/sdk:10.0 AS build\nFROM mcr.microsoft.com/dotnet/aspnet:10.0-noble-chiseled AS final\nUSER $APP_UID\n";
Debug.Assert(IsChiseledCompliant(valid));
Debug.Assert(!IsChiseledCompliant("FROM mcr.microsoft.com/dotnet/sdk:10.0\nENTRYPOINT [\"dotnet\",\"app.dll\"]"));
Console.WriteLine("LULUS: ChiseledDockerfileAuditor");

static bool IsChiseledCompliant(string dockerfile)
    => dockerfile.Contains("AS build", StringComparison.Ordinal)
    && dockerfile.Contains("noble-chiseled", StringComparison.Ordinal)
    && dockerfile.Contains("USER $APP_UID", StringComparison.Ordinal);
