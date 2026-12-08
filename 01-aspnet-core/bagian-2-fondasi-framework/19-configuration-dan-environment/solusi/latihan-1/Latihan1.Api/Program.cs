using Microsoft.Extensions.Configuration;

namespace Latihan1.Api;

public static class PrecedenceLoader
{
    public static IConfigurationRoot BuildMerged(
        IDictionary<string, string?> baseSettings,
        IDictionary<string, string?> envSettings,
        string[] cliArgs)
    {
        return new ConfigurationBuilder()
            .AddInMemoryCollection(baseSettings)
            .AddInMemoryCollection(envSettings)
            .AddCommandLine(cliArgs)
            .Build();
    }
}
