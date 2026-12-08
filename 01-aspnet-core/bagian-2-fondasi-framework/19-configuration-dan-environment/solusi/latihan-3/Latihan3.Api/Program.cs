using System.Collections.Concurrent;
using Microsoft.Extensions.Configuration;

namespace Latihan3.Api;

public sealed class QuotaOptions
{
    public const string SectionName = "Quota";
    public int MaxConcurrentJobs { get; set; } = 4;
}

public sealed class LiveQuotaSource : IConfigurationSource
{
    public LiveQuotaProvider Provider { get; } = new();
    public int InitialMaxJobs { get; init; } = 4;

    public IConfigurationProvider Build(IConfigurationBuilder builder)
    {
        Provider.Set("Quota:MaxConcurrentJobs", InitialMaxJobs.ToString());
        return Provider;
    }
}

public sealed class LiveQuotaProvider : ConfigurationProvider
{
    private readonly ConcurrentDictionary<string, string?> _data
        = new(StringComparer.OrdinalIgnoreCase);

    public override void Set(string key, string? value)
    {
        _data[key] = value;
        Data = new Dictionary<string, string?>(_data, StringComparer.OrdinalIgnoreCase);
    }

    public void PublishUpdate(int nextMaxJobs)
    {
        Set("Quota:MaxConcurrentJobs", nextMaxJobs.ToString());
        OnReload();
    }
}
